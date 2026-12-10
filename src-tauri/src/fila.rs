// Fila de trabalhos: estado em memória, agendador com limite de simultâneos e execução do yt-dlp (D8, D10, D11).
use crate::capitulos;
use crate::dados::{self, Dados};
use crate::deps::Deps;
use crate::erros::traduzir;
use crate::ffmpeg::{self, Etiqueta};
use crate::ferramentas;
use crate::historico::{self, ItemHistorico};
use crate::legenda;
use crate::pedido::{ler_tempo, montar_args, Contexto, Legendas, Pedido};
use crate::processo::{self, Linha};
use serde::{Deserialize, Serialize};
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncBufReadExt, AsyncReadExt, BufReader};
use tokio::sync::Notify;

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "lowercase")]
#[allow(dead_code)] // Analisando ainda não é usado (a análise acontece fora da fila)
pub enum Estado {
    Esperando,
    Agendado,
    Analisando,
    Baixando,
    Processando,
    Pausado,
    Concluido,
    Falhou,
    Cancelado,
}

impl Estado {
    fn ativo(self) -> bool {
        matches!(self, Estado::Analisando | Estado::Baixando | Estado::Processando)
    }
    fn final_(self) -> bool {
        matches!(self, Estado::Concluido | Estado::Falhou | Estado::Cancelado)
    }
}

// Códigos de erro que o próprio app gera (o resto vem do texto do yt-dlp e passa por `traduzir`).
const CODIGOS_PROPRIOS: [&str; 12] = ["deps_bloqueado", "trecho", "sem_capitulos", "album", "cancelado", "so_link", "sem_video", "quadro", "arquivo", "sem_legenda", "formato", "ferramenta"];

pub struct Job {
    id: u64,
    pedido: Pedido,
    estado: Estado,
    titulo: String,
    pct: f32,
    etapa: String,
    velocidade: String,
    restante: String,
    pid: Option<u32>,
    geracao: u64, // número da execução atual: pausar e retomar criam execuções novas e as antigas não mexem no job
    arquivos: Vec<String>,
    erro: Option<String>,
    ultimo_emit: Option<Instant>,
}

#[derive(Serialize, Clone)]
pub struct JobVisao {
    id: u64,
    estado: Estado,
    titulo: String,
    etapa: String,
    pct: f32,
    velocidade: String,
    restante: String,
    pausavel: bool,
    arquivos: Vec<String>,
    erro: Option<String>,
    inicio_em: Option<i64>, // agendado para esta hora (ms desde 1970), só enquanto o estado é Agendado
}

impl Job {
    // Pausar só existe no download do yt-dlp (retoma do .part). Corte por trecho não retoma: recomeça do zero (D11).
    fn pausavel(&self) -> bool {
        self.estado == Estado::Baixando && self.etapa == "baixar" && (self.pedido.modo_capitulos() || self.pedido.trecho_ativo().is_none())
    }
    fn visao(&self, deps_pronto: bool) -> JobVisao {
        let etapa = if self.estado == Estado::Esperando && !deps_pronto { "preparando".to_string() } else { self.etapa.clone() };
        JobVisao {
            id: self.id,
            estado: self.estado,
            titulo: self.titulo.clone(),
            etapa,
            pct: self.pct,
            velocidade: self.velocidade.clone(),
            restante: self.restante.clone(),
            pausavel: self.pausavel(),
            arquivos: self.arquivos.clone(),
            erro: self.erro.clone(),
            inicio_em: if self.estado == Estado::Agendado { self.pedido.inicio_em } else { None },
        }
    }
}

pub struct Fila {
    app: AppHandle,
    dados: Dados,
    deps: Arc<Deps>,
    jobs: Mutex<Vec<Job>>,
    proximo_id: AtomicU64,
    limite: AtomicUsize,
    velocidade: Mutex<Option<String>>,
    pub acorda: Arc<Notify>,
    pub atualizando: AtomicBool,
    pronto_visto: AtomicBool,
}

impl Fila {
    pub fn novo(app: AppHandle, dados: Dados, deps: Arc<Deps>, acorda: Arc<Notify>) -> Fila {
        Fila {
            app,
            dados,
            deps,
            jobs: Mutex::new(Vec::new()),
            proximo_id: AtomicU64::new(1),
            limite: AtomicUsize::new(2),
            velocidade: Mutex::new(None),
            acorda,
            atualizando: AtomicBool::new(false),
            pronto_visto: AtomicBool::new(false),
        }
    }

    // Grava a fila em fila.json (D8): a cada mudança de estado, para sobreviver a fechar o app de qualquer jeito.
    pub fn salvar(&self) {
        static TRAVA: Mutex<()> = Mutex::new(());
        let _g = TRAVA.lock().unwrap_or_else(|e| e.into_inner());
        let v: Vec<serde_json::Value> = self
            .jobs
            .lock()
            .unwrap()
            .iter()
            .map(|j| serde_json::json!({"id": j.id, "pedido": j.pedido, "estado": j.estado, "titulo": j.titulo, "etapa": j.etapa, "pct": j.pct, "arquivos": j.arquivos, "erro": j.erro}))
            .collect();
        let _ = dados::gravar_json(&self.dados.fila_json(), &serde_json::Value::Array(v));
    }

    // Ao abrir: o que estava esperando, agendado ou baixando volta como pausado (retoma do .part). Só os 100 últimos finais ficam.
    pub fn restaurar(&self) {
        let v = dados::ler_json(&self.dados.fila_json());
        let Some(lista) = v.as_array() else { return };
        let mut jobs = self.jobs.lock().unwrap();
        let mut maior = 0u64;
        for x in lista {
            let (Some(id), Ok(pedido), Ok(estado)) = (x["id"].as_u64(), serde_json::from_value::<Pedido>(x["pedido"].clone()), serde_json::from_value::<Estado>(x["estado"].clone())) else { continue };
            maior = maior.max(id);
            let estado = if estado.final_() { estado } else { Estado::Pausado };
            jobs.push(Job {
                id,
                pedido,
                estado,
                titulo: x["titulo"].as_str().unwrap_or("").to_string(),
                pct: x["pct"].as_f64().unwrap_or(0.0) as f32,
                etapa: "baixar".into(),
                velocidade: String::new(),
                restante: String::new(),
                pid: None,
                geracao: 0,
                arquivos: x["arquivos"].as_array().map(|a| a.iter().filter_map(|s| s.as_str().map(String::from)).collect()).unwrap_or_default(),
                erro: x["erro"].as_str().map(String::from),
                ultimo_emit: None,
            });
        }
        let finais = jobs.iter().filter(|j| j.estado.final_()).count();
        let mut sobrar = finais.saturating_sub(100);
        jobs.retain(|j| if j.estado.final_() && sobrar > 0 { sobrar -= 1; false } else { true });
        self.proximo_id.store(maior + 1, Ordering::SeqCst);
    }

    // Trava da atualização do yt-dlp: só uma por vez e só com a fila parada (D7). Devolve false se não conseguiu.
    pub fn travar_atualizacao(&self) -> bool {
        if self.atualizando.compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst).is_err() {
            return false;
        }
        if self.ativos() > 0 {
            self.atualizando.store(false, Ordering::SeqCst);
            return false;
        }
        true
    }

    pub fn ativos(&self) -> usize {
        self.jobs.lock().unwrap().iter().filter(|j| j.estado.ativo()).count()
    }

    fn emitir_visao(&self, v: JobVisao) {
        let _ = self.app.emit("job", v);
    }

    // Muda o job e emite o evento; o progresso é limitado a um evento a cada 250 ms por job.
    fn mexer<F: FnOnce(&mut Job)>(&self, id: u64, forcar: bool, f: F) {
        let pronto = self.deps.pronto();
        let visao = {
            let mut jobs = self.jobs.lock().unwrap();
            let Some(j) = jobs.iter_mut().find(|j| j.id == id) else { return };
            f(j);
            if forcar || j.ultimo_emit.map(|t| t.elapsed() > Duration::from_millis(250)).unwrap_or(true) {
                j.ultimo_emit = Some(Instant::now());
                Some(j.visao(pronto))
            } else {
                None
            }
        };
        if let Some(v) = visao {
            self.emitir_visao(v);
        }
        if forcar {
            self.salvar();
        }
    }

    fn emitir_todos(&self) {
        let v = self.listar();
        for j in v {
            self.emitir_visao(j);
        }
    }

    pub fn listar(&self) -> Vec<JobVisao> {
        let pronto = self.deps.pronto();
        self.jobs.lock().unwrap().iter().map(|j| j.visao(pronto)).collect()
    }

    pub fn enfileirar(&self, pedidos: Vec<Pedido>) -> Vec<u64> {
        let mut ids = Vec::new();
        for p in pedidos {
            let id = self.proximo_id.fetch_add(1, Ordering::SeqCst);
            let titulo = if p.titulo.is_empty() { p.origem.clone() } else { p.titulo.clone() };
            // Agendar (T17): só vale com o app aberto; hora no passado começa já.
            let agendado = p.inicio_em.map(|t| t > dados::agora_ms()).unwrap_or(false);
            let job = Job {
                id,
                pedido: p,
                estado: if agendado { Estado::Agendado } else { Estado::Esperando },
                titulo,
                pct: 0.0,
                etapa: "baixar".into(),
                velocidade: String::new(),
                restante: String::new(),
                pid: None,
                geracao: 0,
                arquivos: Vec::new(),
                erro: None,
                ultimo_emit: None,
            };
            let v = job.visao(self.deps.pronto());
            self.jobs.lock().unwrap().push(job);
            self.emitir_visao(v);
            ids.push(id);
        }
        self.salvar();
        self.acorda.notify_one();
        ids
    }

    pub fn configurar(&self, limite: u8, velocidade: String) {
        self.limite.store((limite as usize).clamp(1, 3), Ordering::SeqCst);
        *self.velocidade.lock().unwrap() = if velocidade.trim().is_empty() { None } else { Some(velocidade) };
        self.acorda.notify_one();
    }

    // Marca o estado ANTES de matar, para o fim do processo não virar Falhou (plano, seção 3).
    pub fn cancelar(&self, id: u64) -> Result<(), String> {
        let pid;
        let sem_processo;
        {
            let mut jobs = self.jobs.lock().unwrap();
            let j = jobs.iter_mut().find(|j| j.id == id).ok_or("nao_achei")?;
            if j.estado.final_() {
                return Err("estado".into());
            }
            sem_processo = j.pid.is_none() || j.estado == Estado::Pausado;
            pid = j.pid.take();
            j.estado = Estado::Cancelado;
            j.restante.clear();
            j.velocidade.clear();
            j.erro = None;
        }
        if let Some(p) = pid {
            processo::matar_arvore(p);
        }
        if sem_processo {
            let _ = std::fs::remove_dir_all(self.dados.tmp(id));
        }
        self.mexer(id, true, |_| {});
        self.acorda.notify_one();
        Ok(())
    }

    pub fn pausar(&self, id: u64) -> Result<(), String> {
        let pid;
        {
            let mut jobs = self.jobs.lock().unwrap();
            let j = jobs.iter_mut().find(|j| j.id == id).ok_or("nao_achei")?;
            if !j.pausavel() {
                return Err("estado".into());
            }
            pid = j.pid.take();
            j.estado = Estado::Pausado;
            j.velocidade.clear();
            j.restante.clear();
        }
        if let Some(p) = pid {
            processo::matar_arvore(p);
        }
        self.mexer(id, true, |_| {});
        self.acorda.notify_one();
        Ok(())
    }

    pub fn retomar(&self, id: u64) -> Result<(), String> {
        {
            let mut jobs = self.jobs.lock().unwrap();
            let j = jobs.iter_mut().find(|j| j.id == id).ok_or("nao_achei")?;
            if j.estado != Estado::Pausado {
                return Err("estado".into());
            }
            j.estado = Estado::Esperando;
            j.etapa = "baixar".into();
        }
        self.mexer(id, true, |_| {});
        self.acorda.notify_one();
        Ok(())
    }

    pub fn remover(&self, id: u64) -> Result<(), String> {
        {
            let mut jobs = self.jobs.lock().unwrap();
            let pos = jobs.iter().position(|j| j.id == id).ok_or("nao_achei")?;
            if !jobs[pos].estado.final_() {
                return Err("estado".into());
            }
            jobs.remove(pos);
        }
        self.salvar();
        let _ = self.app.emit("job-removido", id);
        Ok(())
    }

    pub fn limpar_concluidos(&self) {
        let ids: Vec<u64> = {
            let mut jobs = self.jobs.lock().unwrap();
            let ids = jobs.iter().filter(|j| j.estado.final_()).map(|j| j.id).collect();
            jobs.retain(|j| !j.estado.final_());
            ids
        };
        self.salvar();
        for id in ids {
            let _ = self.app.emit("job-removido", id);
        }
    }

    // Ao fechar o app: o que não terminou fica Pausado (e salvo) ANTES de matar os processos, para o fim deles não virar
    // "Falhou" nem apagar a pasta temporária com o .part (T27).
    pub fn pausar_tudo_ao_sair(&self) {
        for j in self.jobs.lock().unwrap().iter_mut() {
            if !j.estado.final_() {
                j.estado = Estado::Pausado;
            }
        }
        self.salvar();
    }

    pub fn matar_todos(&self) {
        for j in self.jobs.lock().unwrap().iter() {
            if let Some(p) = j.pid {
                processo::matar_arvore(p);
            }
        }
    }

    pub async fn laco(self: Arc<Self>) {
        loop {
            let _ = tokio::time::timeout(Duration::from_secs(1), self.acorda.notified()).await;
            self.iniciar_prontos();
        }
    }

    fn iniciar_prontos(self: &Arc<Self>) {
        let pronto = self.deps.pronto();
        if self.pronto_visto.swap(pronto, Ordering::SeqCst) != pronto {
            self.emitir_todos();
        }
        // Só começa quando yt-dlp, Deno e ffmpeg estão prontos (D6) e fora da atualização do yt-dlp (D7).
        if !pronto || self.atualizando.load(Ordering::SeqCst) {
            return;
        }
        let limite = self.limite.load(Ordering::SeqCst);
        let iniciar: Vec<(JobVisao, u64)> = {
            let mut jobs = self.jobs.lock().unwrap();
            if self.atualizando.load(Ordering::SeqCst) {
                return;
            }
            let agora = dados::agora_ms();
            let ativos = jobs.iter().filter(|j| j.estado.ativo()).count();
            let mut livres = limite.saturating_sub(ativos);
            let mut v = Vec::new();
            for j in jobs.iter_mut() {
                if livres == 0 {
                    break;
                }
                let vencido = j.estado == Estado::Agendado && j.pedido.inicio_em.map(|t| t <= agora).unwrap_or(true);
                if j.estado == Estado::Esperando || vencido {
                    j.estado = Estado::Baixando;
                    j.etapa = "baixar".into();
                    j.pct = 0.0;
                    j.geracao += 1;
                    j.ultimo_emit = Some(Instant::now());
                    v.push((j.visao(true), j.geracao));
                    livres -= 1;
                }
            }
            v
        };
        if !iniciar.is_empty() {
            self.salvar();
        }
        for (v, geracao) in iniciar {
            let id = v.id;
            self.emitir_visao(v);
            tauri::async_runtime::spawn(self.clone().executar(id, geracao));
        }
    }

    async fn executar(self: Arc<Self>, id: u64, geracao: u64) {
        let pedido = {
            let jobs = self.jobs.lock().unwrap();
            match jobs.iter().find(|j| j.id == id) {
                Some(j) => j.pedido.clone(),
                None => return,
            }
        };
        let tmp = self.dados.tmp(id);
        let _ = std::fs::create_dir_all(&tmp);
        let deno = self.dados.deno();
        let ctx = Contexto {
            pasta: if pedido.pasta.is_empty() { dados::pasta_downloads() } else { pedido.pasta.clone() },
            tmp: tmp.clone(),
            ffmpeg: self.dados.ffmpeg_dir(),
            deno: if deno.is_file() { Some(deno) } else { None },
            velocidade: self.velocidade.lock().unwrap().clone(),
            teste: dados::modo_teste(),
        };
        // Trecho com fim antes do início (ou fora do formato): falha logo, sem chamar o yt-dlp.
        if !pedido.modo_capitulos() {
            if let Some(t) = pedido.trecho_ativo() {
                if t.secao().is_err() {
                    self.terminar(id, geracao, false, "trecho");
                    self.acorda.notify_one();
                    return;
                }
            }
        }
        let ferramenta = !pedido.ferramenta.is_empty();
        let local = ferramenta && !pedido.origem.starts_with("http") && std::path::Path::new(&pedido.origem).is_file();
        if ferramenta && pedido.ferramenta == "estudo" && local {
            self.terminar(id, geracao, false, "so_link");
            self.acorda.notify_one();
            return;
        }
        let fonte_dir = tmp.join("fonte");
        let (mut ok, mut erro) = if local {
            (true, String::new())
        } else if ferramenta {
            let pf = fonte_pedido(&pedido);
            let c2 = Contexto { pasta: fonte_dir.display().to_string(), tmp: ctx.tmp.clone(), ffmpeg: ctx.ffmpeg.clone(), deno: ctx.deno.clone(), velocidade: ctx.velocidade.clone(), teste: ctx.teste };
            match self.rodar_ytdlp(id, geracao, &pf, &c2).await {
                Some(r) => r,
                None => return,
            }
        } else {
            match self.rodar_ytdlp(id, geracao, &pedido, &ctx).await {
                Some(r) => r,
                None => return,
            }
        };
        if ok && ferramenta {
            let entrada = if local { Some(std::path::PathBuf::from(&pedido.origem)) } else { achar_fonte(&fonte_dir) };
            let base = if local {
                std::path::Path::new(&pedido.origem).file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_default()
            } else {
                self.jobs.lock().unwrap().iter().find(|j| j.id == id).map(|j| j.titulo.clone()).unwrap_or_default()
            };
            match entrada {
                Some(e) => match self.aplicar_ferramenta(id, geracao, &pedido, &ctx, e, &base).await {
                    Ok(arquivos) => self.mexer(id, true, |j| if j.geracao == geracao { j.arquivos = arquivos }),
                    Err(c) => {
                        ok = false;
                        erro = c;
                    }
                },
                None => {
                    ok = false;
                    erro = "arquivo".into();
                }
            }
        }
        if ok && !ferramenta && !pedido.modo_capitulos() && (pedido.pos_volume || pedido.pos_mb > 0) {
            if let Err(codigo) = self.pos_processar(id, geracao, &pedido, &ctx).await {
                ok = false;
                erro = codigo;
            }
        }
        if ok && pedido.modo_capitulos() {
            if let Err(codigo) = self.finalizar_capitulos(id, geracao, &pedido, &ctx).await {
                ok = false;
                erro = codigo;
            }
        }
        if ok && pedido.so_novos {
            self.dados.anotar_arquivado(&pedido.chave);
        }
        self.terminar(id, geracao, ok, &erro);
        self.acorda.notify_one();
    }

    // Roda o yt-dlp do pedido. None = o trabalho já terminou aqui (falha ao abrir, cancelado ou pausado antes de começar).
    async fn rodar_ytdlp(&self, id: u64, geracao: u64, pedido: &Pedido, ctx: &Contexto) -> Option<(bool, String)> {
        let mut cmd = processo::comando(&self.dados.ytdlp());
        cmd.args(montar_args(pedido, ctx)).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
        let mut filho = match cmd.spawn() {
            Ok(f) => f,
            Err(_) => {
                self.terminar(id, geracao, false, "deps_bloqueado");
                return None;
            }
        };
        let pid = filho.id();
        // Se foi cancelado ou pausado entre o início e o spawn, encerra já.
        let continua = {
            let mut jobs = self.jobs.lock().unwrap();
            match jobs.iter_mut().find(|j| j.id == id) {
                Some(j) if j.estado == Estado::Baixando && j.geracao == geracao => {
                    j.pid = pid;
                    true
                }
                _ => false,
            }
        };
        if !continua {
            if let Some(p) = pid {
                processo::matar_arvore(p);
            }
            let _ = filho.wait().await;
            self.terminar(id, geracao, false, "");
            self.acorda.notify_one();
            return None;
        }
        let mut erro_pipe = filho.stderr.take();
        let leitor = tauri::async_runtime::spawn(async move {
            let mut b = Vec::new();
            if let Some(e) = erro_pipe.as_mut() {
                let _ = e.read_to_end(&mut b).await;
            }
            String::from_utf8_lossy(&b).to_string()
        });
        let mut saida = BufReader::new(filho.stdout.take().unwrap());
        let mut buf = Vec::new();
        loop {
            buf.clear();
            match saida.read_until(b'\n', &mut buf).await {
                Ok(0) | Err(_) => break,
                Ok(_) => {}
            }
            let linha = String::from_utf8_lossy(&buf).to_string();
            match processo::interpretar(linha.trim_end()) {
                Linha::Titulo(t) => self.mexer(id, true, |j| if j.geracao == geracao { j.titulo = t }),
                Linha::Progresso { pct, velocidade, restante } => self.mexer(id, false, |j| {
                    if j.estado == Estado::Baixando && j.geracao == geracao {
                        j.etapa = "baixar".into();
                        j.pct = pct;
                        j.velocidade = velocidade;
                        j.restante = restante;
                    }
                }),
                Linha::Arquivo(f) => self.mexer(id, true, |j| if j.geracao == geracao { j.arquivos.push(f) }),
                Linha::Etapa(e) => self.mexer(id, true, |j| {
                    if j.estado == Estado::Baixando && j.geracao == geracao {
                        j.estado = Estado::Processando;
                        j.etapa = e.into();
                        j.velocidade.clear();
                        j.restante.clear();
                    }
                }),
                Linha::Outra => {}
            }
        }
        let ok = filho.wait().await.map(|s| s.success()).unwrap_or(false);
        self.mexer(id, false, |j| if j.geracao == geracao { j.pid = None }); // o processo morreu: o PID pode ser reaproveitado pelo Windows
        let erro = leitor.await.unwrap_or_default();
        Some((ok, erro))
    }

    // Fim do processo: respeita o que o usuário já decidiu (cancelado ou pausado). Uma execução antiga (de antes de
    // pausar e retomar) não mexe no job nem apaga a pasta temporária da execução nova.
    fn terminar(&self, id: u64, geracao: u64, ok: bool, erro: &str) {
        let mut apagar_tmp = true;
        self.mexer(id, true, |j| {
            if j.geracao != geracao {
                apagar_tmp = false;
                return;
            }
            j.pid = None;
            j.velocidade.clear();
            j.restante.clear();
            match j.estado {
                // Se o download já tinha terminado quando a pausa chegou, vale o resultado e não a pausa.
                Estado::Pausado if !ok => apagar_tmp = false,
                Estado::Cancelado => {}
                _ if ok => {
                    j.estado = Estado::Concluido;
                    j.pct = 100.0;
                    j.etapa = "baixar".into();
                }
                _ => {
                    j.estado = Estado::Falhou;
                    j.erro = Some(if CODIGOS_PROPRIOS.contains(&erro) || erro.starts_with("outro:") { erro.to_string() } else { traduzir(erro) });
                }
            }
        });
        if apagar_tmp {
            let _ = std::fs::remove_dir_all(self.dados.tmp(id));
        }
        if ok {
            let item = self.jobs.lock().unwrap().iter().find(|j| j.id == id && j.geracao == geracao && j.estado == Estado::Concluido).map(|j| {
                let mut p = j.pedido.clone();
                p.inicio_em = None;
                ItemHistorico { id: dados::agora_ms(), titulo: j.titulo.clone(), origem: j.pedido.origem.clone(), arquivos: j.arquivos.clone(), quando: dados::agora_ms(), pedido: p }
            });
            if let Some(i) = item {
                historico::adicionar(&self.dados, i);
            }
        }
    }

    fn ativo(&self, id: u64, geracao: u64) -> bool {
        self.jobs.lock().unwrap().iter().any(|j| j.id == id && j.geracao == geracao && j.estado != Estado::Cancelado)
    }

    // Depois do yt-dlp (T12 e T13): pega só as partes marcadas, etiqueta o álbum e leva tudo para <pasta>\<título do vídeo>.
    async fn finalizar_capitulos(&self, id: u64, geracao: u64, pedido: &Pedido, ctx: &Contexto) -> Result<(), String> {
        let mut criados: Vec<String> = Vec::new();
        let r = self.finalizar_capitulos_interno(id, geracao, pedido, ctx, &mut criados).await;
        if r.is_err() {
            // Cancelou ou falhou no meio: não deixa faixas soltas na pasta de destino.
            for f in &criados {
                let _ = std::fs::remove_file(f);
            }
        }
        r
    }

    async fn finalizar_capitulos_interno(&self, id: u64, geracao: u64, pedido: &Pedido, ctx: &Contexto, criados: &mut Vec<String>) -> Result<(), String> {
        let etapa = if pedido.album { "album" } else { "capitulos" };
        self.mexer(id, true, |j| {
            if j.geracao == geracao && matches!(j.estado, Estado::Baixando | Estado::Processando) {
                j.estado = Estado::Processando;
                j.etapa = etapa.into();
                j.pct = 0.0;
                j.velocidade.clear();
                j.restante.clear();
            }
        });
        let trabalho = ctx.tmp.join("cap");
        let info = std::fs::read(ctx.tmp.join("info").join("info.info.json"))
            .ok()
            .and_then(|b| serde_json::from_slice::<serde_json::Value>(&b).ok())
            .map(|v| capitulos::ler_info(&v))
            .unwrap_or_default();
        let partes = capitulos::selecionar(capitulos::listar_partes(&trabalho), pedido.capitulos.as_deref());
        if partes.is_empty() {
            return Err("sem_capitulos".into());
        }
        let destino = std::path::Path::new(&ctx.pasta).join(capitulos::nome_de_pasta(if info.titulo.is_empty() { "CLSave" } else { &info.titulo }));
        std::fs::create_dir_all(&destino).map_err(|_| "album".to_string())?;
        let capa = std::fs::read_dir(&trabalho).ok().and_then(|d| {
            d.flatten().map(|e| e.path()).find(|p| p.extension().map(|e| e.eq_ignore_ascii_case("jpg")).unwrap_or(false))
        });
        let total = partes.len() as u32;
        let mut feitos: Vec<String> = Vec::new();
        for (i, (num, origem)) in partes.iter().enumerate() {
            if !self.ativo(id, geracao) {
                return Err("cancelado".into());
            }
            let nome = origem.file_name().ok_or("album")?;
            let alvo = destino.join(nome);
            // Só apaga numa falha o que este trabalho criou (nunca um arquivo que já existia ali).
            if !alvo.exists() {
                criados.push(alvo.display().to_string());
            }
            if pedido.album {
                let titulo = info.capitulos.get((*num as usize).saturating_sub(1)).filter(|t| !t.is_empty()).cloned()
                    .unwrap_or_else(|| capitulos::titulo_do_arquivo(&nome.to_string_lossy()));
                let album = if info.titulo.is_empty() { pedido.titulo.as_str() } else { info.titulo.as_str() };
                let et = Etiqueta { titulo: &titulo, artista: &info.artista, album, faixa: i as u32 + 1, total };
                let mut cmd = processo::comando(&ctx.ffmpeg.join("ffmpeg.exe"));
                cmd.args(ffmpeg::args_etiqueta(origem, capa.as_deref(), &alvo, &et)).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
                let mut filho = cmd.spawn().map_err(|_| "deps_bloqueado".to_string())?;
                let pid = filho.id();
                self.mexer(id, true, |j| if j.geracao == geracao { j.pid = pid });
                let ok = filho.wait().await.map(|s| s.success()).unwrap_or(false);
                self.mexer(id, true, |j| if j.geracao == geracao { j.pid = None });
                if !self.ativo(id, geracao) {
                    return Err("cancelado".into());
                }
                if !ok {
                    return Err("album".into());
                }
            } else if std::fs::rename(origem, &alvo).is_err() {
                std::fs::copy(origem, &alvo).map_err(|_| "album".to_string())?;
            }
            feitos.push(alvo.display().to_string());
            let pct = (i as f32 + 1.0) * 100.0 / total as f32;
            self.mexer(id, true, |j| if j.geracao == geracao { j.pct = pct });
        }
        self.mexer(id, true, |j| if j.geracao == geracao { j.arquivos = feitos });
        Ok(())
    }

    // Depois de baixar (predefinições): igualar o volume e/ou comprimir cada arquivo e trocar o original pelo resultado.
    async fn pos_processar(&self, id: u64, geracao: u64, pedido: &Pedido, ctx: &Contexto) -> Result<(), String> {
        let arquivos: Vec<String> = self.jobs.lock().unwrap().iter().find(|j| j.id == id).map(|j| j.arquivos.clone()).unwrap_or_default();
        let midia = ["mp4", "mkv", "webm", "mp3", "m4a", "opus", "flac", "wav"];
        let mut finais: Vec<String> = Vec::new();
        for (i, f) in arquivos.iter().enumerate() {
            let original = std::path::PathBuf::from(f);
            let ext = original.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
            if !original.is_file() || !midia.contains(&ext.as_str()) {
                finais.push(f.clone());
                continue;
            }
            let mut atual = original.clone();
            for (nome, ligado) in [("volume", pedido.pos_volume), ("comprimir", pedido.pos_mb > 0)] {
                if !ligado {
                    continue;
                }
                let dir = ctx.tmp.join(format!("pos{}", i)).join(nome);
                let _ = std::fs::create_dir_all(&dir);
                let c2 = Contexto { pasta: dir.display().to_string(), tmp: ctx.tmp.clone(), ffmpeg: ctx.ffmpeg.clone(), deno: ctx.deno.clone(), velocidade: None, teste: ctx.teste };
                let mut p2 = pedido.clone();
                p2.ferramenta = nome.into();
                p2.mb = pedido.pos_mb;
                match self.aplicar_ferramenta(id, geracao, &p2, &c2, atual.clone(), "pos").await {
                    Ok(r) => atual = std::path::PathBuf::from(&r[0]),
                    // Comprimir um áudio não faz sentido: segue com o arquivo como está.
                    Err(e) if e == "sem_video" && nome == "comprimir" => {}
                    Err(e) => return Err(e),
                }
            }
            if atual != original {
                let destino = original.with_extension(atual.extension().unwrap_or_default());
                let _ = std::fs::remove_file(&original);
                if std::fs::rename(&atual, &destino).is_err() {
                    std::fs::copy(&atual, &destino).map_err(|_| "arquivo".to_string())?;
                }
                finais.push(destino.display().to_string());
            } else {
                finais.push(f.clone());
            }
        }
        self.mexer(id, true, |j| if j.geracao == geracao { j.arquivos = finais });
        Ok(())
    }

    // Etapa das ferramentas: troca o estado para Processando com o nome da etapa e a porcentagem.
    fn etapa(&self, id: u64, geracao: u64, nome: &str, pct: f32, forcar: bool) {
        self.mexer(id, forcar, |j| {
            if j.geracao == geracao && matches!(j.estado, Estado::Baixando | Estado::Processando) {
                j.estado = Estado::Processando;
                j.etapa = nome.into();
                j.pct = pct;
                j.velocidade.clear();
                j.restante.clear();
            }
        });
    }

    // Um comando do ffmpeg com progresso (`out_time_us` / duração) entre `de` e `ate` por cento. Cancelável.
    async fn rodar_ffmpeg(&self, id: u64, geracao: u64, exe: &std::path::Path, args: Vec<String>, duracao: f64, etapa: &str, de: f32, ate: f32) -> Result<(), String> {
        if !self.ativo(id, geracao) {
            return Err("cancelado".into());
        }
        let mut cmd = processo::comando(exe);
        cmd.args(args).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
        let mut filho = cmd.spawn().map_err(|_| "deps_bloqueado".to_string())?;
        let pid = filho.id();
        self.mexer(id, true, |j| if j.geracao == geracao { j.pid = pid });
        if !self.ativo(id, geracao) {
            if let Some(p) = pid {
                processo::matar_arvore(p);
            }
        }
        let mut erro_pipe = filho.stderr.take();
        let leitor = tauri::async_runtime::spawn(async move {
            let mut b = Vec::new();
            if let Some(e) = erro_pipe.as_mut() {
                let _ = e.read_to_end(&mut b).await;
            }
            String::from_utf8_lossy(&b).to_string()
        });
        let mut saida = BufReader::new(filho.stdout.take().unwrap());
        let mut buf = Vec::new();
        loop {
            buf.clear();
            match saida.read_until(b'\n', &mut buf).await {
                Ok(0) | Err(_) => break,
                Ok(_) => {}
            }
            let linha = String::from_utf8_lossy(&buf).to_string();
            if let Some(us) = linha.trim().strip_prefix("out_time_us=").and_then(|v| v.parse::<f64>().ok()) {
                let frac = (us / 1e6 / duracao.max(0.001)).clamp(0.0, 1.0) as f32;
                self.etapa(id, geracao, etapa, de + (ate - de) * frac, false);
            }
        }
        let ok = filho.wait().await.map(|s| s.success()).unwrap_or(false);
        self.mexer(id, false, |j| if j.geracao == geracao { j.pid = None });
        let erro = leitor.await.unwrap_or_default();
        if !self.ativo(id, geracao) {
            return Err("cancelado".into());
        }
        if !ok {
            let ultima = erro.lines().rev().find(|l| !l.trim().is_empty()).unwrap_or("").trim().to_string();
            return Err(format!("outro:{}", ultima));
        }
        Ok(())
    }

    // Aplica a ferramenta ao arquivo `entrada` e devolve os arquivos criados em `ctx.pasta`.
    async fn aplicar_ferramenta(&self, id: u64, geracao: u64, pedido: &Pedido, ctx: &Contexto, entrada: std::path::PathBuf, base: &str) -> Result<Vec<String>, String> {
        let ferr = pedido.ferramenta.as_str();
        let ffmpeg = ctx.ffmpeg.join("ffmpeg.exe");
        let sonda = ferramentas::sondar(&ctx.ffmpeg.join("ffprobe.exe"), &entrada).await?;
        let pasta = std::path::PathBuf::from(&ctx.pasta);
        std::fs::create_dir_all(&pasta).map_err(|_| "arquivo".to_string())?;
        let nome = capitulos::nome_de_pasta(if base.trim().is_empty() { "CLSave" } else { base });
        self.etapa(id, geracao, ferr, 0.0, true);
        if ferr == "estudo" {
            let mp3 = ferramentas::nome_saida(&pasta, &nome, "1,5x", "mp3");
            let txt = ferramentas::nome_saida(&pasta, &nome, "", "txt");
            let leg = std::fs::read_dir(entrada.parent().unwrap_or(&pasta)).ok().and_then(|d| {
                d.flatten().map(|e| e.path()).find(|p| p.extension().map(|e| e == "vtt" || e == "srt").unwrap_or(false))
            });
            let Some(leg) = leg else { return Err("sem_legenda".into()) };
            let texto = legenda::para_texto(&String::from_utf8_lossy(&std::fs::read(&leg).map_err(|_| "sem_legenda".to_string())?));
            if texto.trim().is_empty() {
                return Err("sem_legenda".into());
            }
            std::fs::write(&txt, texto).map_err(|_| "arquivo".to_string())?;
            let r = self.rodar_ffmpeg(id, geracao, &ffmpeg, ferramentas::args_estudo(&entrada, &mp3), sonda.duracao / 1.5, ferr, 0.0, 100.0).await;
            if let Err(e) = r {
                let _ = std::fs::remove_file(&txt);
                let _ = std::fs::remove_file(&mp3);
                return Err(e);
            }
            return Ok(vec![txt.display().to_string(), mp3.display().to_string()]);
        }
        let (ext, sufixo) = ferramentas::extensao_saida(ferr, &pedido.formato, &entrada, &sonda)?;
        let saida = ferramentas::nome_saida(&pasta, &nome, sufixo, &ext);
        let ext_in = entrada.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
        let resultado: Result<(), String> = match ferr {
            "converter" => self.rodar_ffmpeg(id, geracao, &ffmpeg, ferramentas::args_converter(&entrada, &saida, &pedido.formato), sonda.duracao, ferr, 0.0, 100.0).await,
            "quadro" => {
                let em = ler_tempo(&pedido.quadro_em).filter(|t| *t < sonda.duracao).ok_or("quadro".to_string())?;
                self.rodar_ffmpeg(id, geracao, &ffmpeg, ferramentas::args_quadro(&entrada, &saida, em), sonda.duracao, ferr, 0.0, 100.0).await
            }
            "vertical" => {
                let copiar = ["mp4", "m4v", "mov"].contains(&ext_in.as_str());
                self.rodar_ffmpeg(id, geracao, &ffmpeg, ferramentas::args_vertical(&entrada, &saida, copiar), sonda.duracao, ferr, 0.0, 100.0).await
            }
            "volume" => self.rodar_ffmpeg(id, geracao, &ffmpeg, ferramentas::args_volume(&entrada, &saida, sonda.tem_video), sonda.duracao, ferr, 0.0, 100.0).await,
            "cortar" => {
                let t = pedido.trecho_ativo().ok_or("trecho".to_string())?;
                t.secao().map_err(|_| "trecho".to_string())?;
                let ini = ler_tempo(&t.inicio).unwrap_or(0.0);
                let fim = ler_tempo(&t.fim).unwrap_or(sonda.duracao).min(sonda.duracao);
                self.rodar_ffmpeg(id, geracao, &ffmpeg, ferramentas::args_cortar(&entrada, &saida, ini, Some(fim - ini), sonda.tem_video), fim - ini, ferr, 0.0, 100.0).await
            }
            "comprimir" => {
                let mb = pedido.mb.max(1);
                let alvo = mb as u64 * 1024 * 1024;
                let log = ctx.tmp.join("passes");
                let mut fator = 1.0;
                let mut r: Result<(), String> = Ok(());
                for tentativa in 0..2 {
                    let (v, a) = ferramentas::taxas_comprimir(mb, sonda.duracao, fator);
                    let [p1, p2] = ferramentas::args_comprimir(&entrada, &saida, &log, v, a);
                    r = self.rodar_ffmpeg(id, geracao, &ffmpeg, p1, sonda.duracao, ferr, 0.0, 50.0).await;
                    if r.is_ok() {
                        r = self.rodar_ffmpeg(id, geracao, &ffmpeg, p2, sonda.duracao, ferr, 50.0, 100.0).await;
                    }
                    let tamanho = std::fs::metadata(&saida).map(|m| m.len()).unwrap_or(0);
                    if r.is_err() || tamanho <= alvo || tentativa == 1 {
                        break;
                    }
                    // Passou do alvo: refaz uma vez com a taxa proporcional ao que sobrou (D14).
                    fator = (alvo as f64 / tamanho as f64) * 0.95;
                }
                r
            }
            _ => Err("ferramenta".into()),
        };
        if let Err(e) = resultado {
            let _ = std::fs::remove_file(&saida);
            return Err(e);
        }
        Ok(vec![saida.display().to_string()])
    }
}

// Pedido que baixa só a fonte de uma ferramenta: melhor vídeo até 1080p (ou o áudio, com legenda, no modo estudo).
fn fonte_pedido(p: &Pedido) -> Pedido {
    let mut f = p.clone();
    f.ferramenta.clear();
    f.fonte = true;
    f.trecho = None;
    f.capitulos = None;
    f.album = false;
    f.inicio_em = None;
    f.subpasta.clear();
    f.indice = 0;
    f.so_novos = false;
    if p.ferramenta == "estudo" {
        f.tipo = "audio".into();
        f.audio = "mp3".into();
        let idioma = p.legendas.as_ref().map(|l| l.idioma.trim().to_string()).filter(|i| !i.is_empty()).unwrap_or_else(|| "pt".into());
        f.legendas = Some(Legendas { idioma, auto: true, embutir: false });
    } else {
        f.legendas = None;
        f.tipo = "video".into();
        f.container = "mp4".into();
        f.altura = 1080;
    }
    f
}

// O arquivo baixado de uma ferramenta: `fonte.<ext>` (nunca legenda, miniatura ou .part).
fn achar_fonte(dir: &std::path::Path) -> Option<std::path::PathBuf> {
    std::fs::read_dir(dir).ok()?.flatten().map(|e| e.path()).find(|p| {
        let nome = p.file_name().map(|n| n.to_string_lossy().to_lowercase()).unwrap_or_default();
        let ext = p.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
        nome.starts_with("fonte.") && !["vtt", "srt", "jpg", "png", "webp", "part", "json", "ytdl"].contains(&ext.as_str())
    })
}
