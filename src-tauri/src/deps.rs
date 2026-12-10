// Fase 0: baixa yt-dlp, Deno e ffmpeg no primeiro uso para a pasta de dados, com checksum (D2, D3, D6, D7).
use crate::dados::{self, Dados};
use crate::fila::Fila;
use crate::processo;
use futures_util::StreamExt;
use serde::Serialize;
use serde_json::json;
use sha2::{Digest, Sha256};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tokio::io::AsyncWriteExt;
use tokio::sync::Notify;

pub struct Item {
    pub chave: &'static str,
    pub arquivo: &'static str,
    pub soma: &'static str,
    pub base: &'static str,
}

// Teto de segurança: nenhum componente passa disso (o maior, o ffmpeg, tem ~93 MB baixados).
const MAX_BAIXADO: u64 = 800 * 1024 * 1024;
const MAX_EXTRAIDO: u64 = 1536 * 1024 * 1024;

pub const ITENS: [Item; 3] = [
    Item { chave: "yt-dlp", arquivo: "yt-dlp.exe", soma: "SHA2-256SUMS", base: "https://github.com/yt-dlp/yt-dlp/releases/latest/download" },
    Item {
        chave: "deno",
        arquivo: "deno-x86_64-pc-windows-msvc.zip",
        soma: "deno-x86_64-pc-windows-msvc.zip.sha256sum",
        base: "https://github.com/denoland/deno/releases/latest/download",
    },
    Item {
        chave: "ffmpeg",
        arquivo: "ffmpeg-master-latest-win64-gpl-shared.zip",
        soma: "checksums.sha256",
        base: "https://github.com/yt-dlp/FFmpeg-Builds/releases/download/latest",
    },
];

fn hex64(t: &str) -> bool {
    t.len() == 64 && t.bytes().all(|b| b.is_ascii_hexdigit())
}

// Primeiro bloco de 64 hexadecimais da linha que termina no nome do arquivo (sem diferenciar maiúscula);
// se nenhuma linha cita o nome (formato do Deno), o primeiro bloco do arquivo.
pub fn achar_hash(texto: &str, nome: &str) -> Option<String> {
    let procurar = |l: &str| l.split_whitespace().find(|t| hex64(t)).map(|t| t.to_lowercase());
    let citam: Vec<&str> = texto
        .lines()
        .filter(|l| l.split_whitespace().last().map(|u| u.trim_start_matches('*') == nome).unwrap_or(false))
        .collect();
    if citam.is_empty() {
        texto.lines().find_map(procurar)
    } else {
        citam.into_iter().find_map(procurar)
    }
}

fn bloq<E>(_: E) -> String {
    "deps_bloqueado".to_string()
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{:02x}", b)).collect()
}

#[derive(Serialize, Clone)]
pub struct EstadoDeps {
    pub ytdlp: String,
    pub ytdlp_ok: bool,
    pub ffmpeg: bool,
    pub js: bool,
    pub pronto: bool,
    pub preparando: bool,
    pub erro: Option<String>,
    pub item: String,
    pub pct: f32,
}

pub struct Deps {
    app: AppHandle,
    pub dados: Dados,
    preparando: AtomicBool,
    erro: Mutex<Option<String>>,
    versao: Mutex<String>,
    atual: Mutex<(String, f32)>,
    pub acorda: Arc<Notify>,
}

impl Deps {
    pub fn novo(app: AppHandle, dados: Dados, acorda: Arc<Notify>) -> Deps {
        Deps {
            app,
            dados,
            preparando: AtomicBool::new(false),
            erro: Mutex::new(None),
            versao: Mutex::new(String::new()),
            atual: Mutex::new((String::new(), 0.0)),
            acorda,
        }
    }

    pub fn ytdlp_ok(&self) -> bool {
        self.dados.ytdlp().is_file()
    }
    pub fn pronto(&self) -> bool {
        self.ytdlp_ok() && self.dados.deno().is_file() && self.dados.ffmpeg_exe().is_file()
    }

    fn tempo() -> Duration {
        let s = std::env::var("CLSAVE_TIMEOUT_DEPS").ok().and_then(|v| v.parse().ok()).unwrap_or(30);
        Duration::from_secs(s)
    }

    fn emitir(&self, item: &str, pct: f32, estado: &str, erro: Option<&str>) {
        *self.atual.lock().unwrap() = (item.to_string(), pct);
        let _ = self.app.emit("deps", json!({ "item": item, "pct": pct, "estado": estado, "erro": erro }));
    }

    pub async fn estado(&self) -> EstadoDeps {
        let precisa_versao = self.ytdlp_ok() && self.versao.lock().unwrap().is_empty();
        if precisa_versao {
            let v = self.ler_versao().await;
            *self.versao.lock().unwrap() = v;
        }
        let (item, pct) = self.atual.lock().unwrap().clone();
        EstadoDeps {
            ytdlp: self.versao.lock().unwrap().clone(),
            ytdlp_ok: self.ytdlp_ok(),
            ffmpeg: self.dados.ffmpeg_exe().is_file(),
            js: self.dados.deno().is_file(),
            pronto: self.pronto(),
            preparando: self.preparando.load(Ordering::SeqCst),
            erro: self.erro.lock().unwrap().clone(),
            item,
            pct,
        }
    }

    async fn ler_versao(&self) -> String {
        match processo::comando(&self.dados.ytdlp()).arg("--version").output().await {
            Ok(o) => String::from_utf8_lossy(&o.stdout).trim().to_string(),
            Err(_) => String::new(),
        }
    }

    // Idempotente: só uma preparação por vez.
    pub fn iniciar(self: &Arc<Self>) {
        if self.preparando.swap(true, Ordering::SeqCst) {
            return;
        }
        *self.erro.lock().unwrap() = None;
        let d = self.clone();
        tauri::async_runtime::spawn(async move {
            let r = d.preparar_tudo().await;
            if let Err(c) = &r {
                *d.erro.lock().unwrap() = Some(c.clone());
                d.emitir("", 0.0, "falhou", Some(c));
            }
            d.preparando.store(false, Ordering::SeqCst);
            d.acorda.notify_one();
        });
    }

    async fn preparar_tudo(&self) -> Result<(), String> {
        let bin = self.dados.bin();
        std::fs::create_dir_all(&bin).map_err(|_| "deps_bloqueado".to_string())?;
        if let Ok(rd) = std::fs::read_dir(&bin) {
            for e in rd.flatten() {
                if e.file_name().to_string_lossy().ends_with(".parcial") {
                    let _ = std::fs::remove_file(e.path());
                }
            }
        }
        let cli = reqwest::Client::builder()
            .connect_timeout(Duration::from_secs(15))
            .user_agent("CLSave")
            .build()
            .map_err(|_| "deps_rede".to_string())?;
        for item in ITENS.iter() {
            let existe = match item.chave {
                "yt-dlp" => self.dados.ytdlp().is_file(),
                "deno" => self.dados.deno().is_file(),
                _ => self.dados.ffmpeg_exe().is_file(),
            };
            if existe {
                continue;
            }
            if let Err(c) = self.instalar(&cli, item).await {
                self.emitir(item.chave, 0.0, "falhou", Some(&c));
                return Err(c);
            }
        }
        self.emitir("", 100.0, "pronto", None);
        Ok(())
    }

    async fn instalar(&self, cli: &reqwest::Client, item: &Item) -> Result<(), String> {
        let base = dados::fonte_deps().unwrap_or_else(|| item.base.to_string());
        let tempo = Self::tempo();
        let parcial = self.dados.bin().join(format!("{}.parcial", item.arquivo));
        let mut sha_ok = String::new();
        for tentativa in 0..2 {
            self.emitir(item.chave, 0.0, "baixando", None);
            let soma = baixar_texto(cli, &format!("{}/{}", base, item.soma), tempo).await?;
            let esperado = achar_hash(&soma, item.arquivo).ok_or("deps_checksum")?;
            let chave = item.chave;
            let obtido = baixar_arquivo(cli, &format!("{}/{}", base, item.arquivo), &parcial, tempo, |p| {
                self.emitir(chave, p, "baixando", None)
            })
            .await
            .inspect_err(|_| {
                let _ = std::fs::remove_file(&parcial);
            })?;
            self.emitir(item.chave, 100.0, "conferindo", None);
            if obtido == esperado {
                sha_ok = obtido;
                break;
            }
            let _ = std::fs::remove_file(&parcial);
            if tentativa == 1 {
                return Err("deps_checksum".into());
            }
        }
        let dados = self.dados.clone();
        let chave = item.chave;
        let p2 = parcial.clone();
        tokio::task::spawn_blocking(move || colocar(&dados, chave, &p2)).await.map_err(|_| "deps_bloqueado".to_string())??;
        let _ = std::fs::remove_file(&parcial);
        let versao = match item.chave {
            "yt-dlp" => {
                if !self.ytdlp_ok() {
                    return Err("deps_bloqueado".into());
                }
                let v = self.ler_versao().await;
                if v.is_empty() {
                    return Err("deps_bloqueado".into());
                }
                *self.versao.lock().unwrap() = v.clone();
                v
            }
            "deno" => {
                if !self.dados.deno().is_file() {
                    return Err("deps_bloqueado".into());
                }
                "latest".to_string()
            }
            _ => {
                if !self.dados.ffmpeg_exe().is_file() {
                    return Err("deps_bloqueado".into());
                }
                "latest".to_string()
            }
        };
        self.registrar(item.chave, &versao, &sha_ok);
        self.emitir(item.chave, 100.0, "pronto", None);
        self.acorda.notify_one();
        Ok(())
    }

    // Registra versão, checksum e datas em versoes.json (D4); atualizado_em controla a atualização do yt-dlp (D7).
    fn registrar(&self, chave: &str, versao: &str, sha: &str) {
        let mut v = dados::ler_json(&self.dados.versoes());
        if !v.is_object() {
            v = json!({});
        }
        let agora = dados::agora_ms();
        let antigo = v[chave]["baixado_em"].as_i64().unwrap_or(agora);
        v[chave] = json!({ "versao": versao, "sha256": sha, "baixado_em": antigo, "atualizado_em": agora });
        let _ = dados::gravar_json(&self.dados.versoes(), &v);
    }

    pub fn precisa_atualizar(&self) -> bool {
        let v = dados::ler_json(&self.dados.versoes());
        let ultima = v["yt-dlp"]["atualizado_em"].as_i64().unwrap_or(0);
        dados::agora_ms() - ultima > 24 * 3600 * 1000
    }

    pub async fn atualizar(&self) -> Result<String, String> {
        let out = processo::comando(&self.dados.ytdlp()).arg("-U").output().await.map_err(|_| "deps_bloqueado".to_string())?;
        let ultima = String::from_utf8_lossy(&out.stdout).lines().rev().find(|l| !l.trim().is_empty()).unwrap_or("").to_string();
        if !out.status.success() {
            return Err("deps_rede".into());
        }
        let v = self.ler_versao().await;
        *self.versao.lock().unwrap() = v.clone();
        let exe = self.dados.ytdlp();
        let sha = tokio::task::spawn_blocking(move || sha_arquivo(&exe)).await.unwrap_or_default();
        self.registrar("yt-dlp", &v, &sha);
        Ok(ultima)
    }
}

fn sha_arquivo(p: &Path) -> String {
    use std::io::Read;
    let mut f = match std::fs::File::open(p) {
        Ok(f) => f,
        Err(_) => return String::new(),
    };
    let mut h = Sha256::new();
    let mut buf = vec![0u8; 1 << 16];
    while let Ok(n) = f.read(&mut buf) {
        if n == 0 {
            break;
        }
        h.update(&buf[..n]);
    }
    hex(&h.finalize())
}

async fn baixar_texto(cli: &reqwest::Client, url: &str, tempo: Duration) -> Result<String, String> {
    let r = tokio::time::timeout(tempo, cli.get(url).send()).await.map_err(|_| "deps_tempo".to_string())?.map_err(|_| "deps_rede".to_string())?;
    if !r.status().is_success() {
        return Err("deps_rede".into());
    }
    tokio::time::timeout(tempo, r.text()).await.map_err(|_| "deps_tempo".to_string())?.map_err(|_| "deps_rede".to_string())
}

// Limites (D6): conexão 15 s (no cliente) e 30 s sem receber byte = falha; sem limite total.
async fn baixar_arquivo(cli: &reqwest::Client, url: &str, destino: &Path, tempo: Duration, mut prog: impl FnMut(f32)) -> Result<String, String> {
    let resp = tokio::time::timeout(tempo, cli.get(url).send()).await.map_err(|_| "deps_tempo".to_string())?.map_err(|_| "deps_rede".to_string())?;
    if !resp.status().is_success() {
        return Err("deps_rede".into());
    }
    let total = resp.content_length().unwrap_or(0);
    let mut arq = tokio::fs::File::create(destino).await.map_err(|_| "deps_bloqueado".to_string())?;
    let mut h = Sha256::new();
    let mut lido: u64 = 0;
    let mut ultimo = -1.0f32;
    let mut fluxo = resp.bytes_stream();
    loop {
        match tokio::time::timeout(tempo, fluxo.next()).await {
            Err(_) => return Err("deps_tempo".into()),
            Ok(None) => break,
            Ok(Some(Err(_))) => return Err("deps_rede".into()),
            Ok(Some(Ok(b))) => {
                h.update(&b);
                arq.write_all(&b).await.map_err(|_| "deps_bloqueado".to_string())?;
                lido += b.len() as u64;
                if lido > MAX_BAIXADO {
                    return Err("deps_rede".into());
                }
                if total > 0 {
                    let p = (lido as f32 * 100.0 / total as f32).floor();
                    if p > ultimo {
                        ultimo = p;
                        prog(p);
                    }
                }
            }
        }
    }
    arq.flush().await.map_err(|_| "deps_bloqueado".to_string())?;
    Ok(hex(&h.finalize()))
}

// Coloca o arquivo baixado no lugar: yt-dlp.exe direto; Deno e ffmpeg saem do zip (só o nome do arquivo, sem pastas).
fn colocar(dados: &Dados, chave: &str, parcial: &Path) -> Result<(), String> {
    match chave {
        "yt-dlp" => std::fs::rename(parcial, dados.ytdlp()).map_err(bloq),
        "deno" => {
            let dir = dados.deno().parent().unwrap().to_path_buf();
            extrair(parcial, &dir, |nome, _| nome == "deno.exe")
        }
        _ => {
            let novo = dados.bin().join("ffmpeg.novo");
            let _ = std::fs::remove_dir_all(&novo);
            extrair(parcial, &novo, |_, caminho| caminho.contains("/bin/"))?;
            if !novo.join("ffmpeg.exe").is_file() {
                let _ = std::fs::remove_dir_all(&novo);
                return Err("deps_bloqueado".into());
            }
            let _ = std::fs::remove_dir_all(dados.ffmpeg_dir());
            std::fs::rename(&novo, dados.ffmpeg_dir()).map_err(bloq)
        }
    }
}

fn extrair(zip: &Path, destino: &Path, quer: impl Fn(&str, &str) -> bool) -> Result<(), String> {
    std::fs::create_dir_all(destino).map_err(bloq)?;
    let mut a = zip::ZipArchive::new(std::fs::File::open(zip).map_err(bloq)?).map_err(bloq)?;
    let mut extraido: u64 = 0;
    for i in 0..a.len() {
        let mut e = a.by_index(i).map_err(bloq)?;
        if e.is_dir() {
            continue;
        }
        let caminho = e.name().map(|n| n.to_string()).unwrap_or_default().replace('\\', "/");
        let nome = caminho.rsplit('/').next().unwrap_or("").to_string();
        if nome.is_empty() || !quer(&nome, &caminho) {
            continue;
        }
        let mut saida = std::fs::File::create(destino.join(&nome)).map_err(bloq)?;
        extraido += std::io::copy(&mut std::io::Read::take(&mut e, MAX_EXTRAIDO), &mut saida).map_err(bloq)?;
        if extraido >= MAX_EXTRAIDO {
            return Err("deps_bloqueado".into());
        }
    }
    Ok(())
}

// Atualização automática (D7): ao abrir, passadas 24 h, `yt-dlp -U` só com a fila vazia; com fila ativa, adia.
pub async fn vigiar(deps: Arc<Deps>, fila: Arc<Fila>) {
    let atraso = std::env::var("CLSAVE_ATRASO_ATUALIZACAO").ok().and_then(|v| v.parse().ok()).unwrap_or(5000u64);
    tokio::time::sleep(Duration::from_millis(atraso)).await;
    let mut avisou = false;
    loop {
        tokio::time::sleep(Duration::from_secs(1)).await;
        if !deps.ytdlp_ok() || !deps.precisa_atualizar() {
            if deps.ytdlp_ok() {
                return;
            }
            continue;
        }
        if !fila.travar_atualizacao() {
            if !avisou {
                avisou = true;
                deps.emitir("yt-dlp", 0.0, "adiado", None);
            }
            continue;
        }
        deps.emitir("yt-dlp", 0.0, "atualizando", None);
        let r = deps.atualizar().await;
        fila.atualizando.store(false, Ordering::SeqCst);
        fila.acorda.notify_one();
        match r {
            Ok(_) => deps.emitir("yt-dlp", 100.0, "pronto", None),
            Err(c) => deps.emitir("yt-dlp", 0.0, "falhou", Some(&c)),
        }
        return; // uma tentativa por abertura
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    const H: &str = "efdeb5d780faba02b4af2dddaaae6b360c188f97f0e43774df56e0240b7aeade";

    #[test]
    fn hash_do_formato_sha256sums() {
        let t = format!("{}  yt-dlp.exe\n{}  yt-dlp_x86.exe\n", H, "0".repeat(64));
        assert_eq!(achar_hash(&t, "yt-dlp.exe").unwrap(), H);
        assert_eq!(achar_hash(&t, "yt-dlp_x86.exe").unwrap(), "0".repeat(64));
        assert!(achar_hash("sem hash aqui", "yt-dlp.exe").is_none());
    }

    #[test]
    fn hash_do_formato_powershell_do_deno_em_maiuscula() {
        let t = format!("Algorithm : SHA256\nHash      : {}\nPath      : C:\\a\\deno.zip\n", H.to_uppercase());
        assert_eq!(achar_hash(&t, "deno-x86_64-pc-windows-msvc.zip").unwrap(), H);
    }

    #[test]
    fn hash_do_ffmpeg_com_asterisco_e_varias_linhas() {
        let t = format!("{}  ffmpeg-master-latest-linux64-gpl.tar.xz\n{} *ffmpeg-master-latest-win64-gpl-shared.zip\n", "1".repeat(64), H);
        assert_eq!(achar_hash(&t, "ffmpeg-master-latest-win64-gpl-shared.zip").unwrap(), H);
    }

    #[test]
    fn hex_minusculo() {
        assert_eq!(hex(&[0, 15, 255]), "000fff");
    }
}
