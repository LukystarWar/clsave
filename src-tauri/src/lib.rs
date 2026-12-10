mod analise;
mod capitulos;
mod dados;
mod deps;
mod erros;
mod ffmpeg;
mod ferramentas;
mod fila;
mod historico;
mod legenda;
mod pedido;
mod processo;

use analise::Analise;
use dados::Dados;
use deps::{Deps, EstadoDeps};
use fila::{Fila, JobVisao};
use pedido::{args_js, Pedido};
use std::os::windows::process::CommandExt;
use std::sync::Arc;
use tauri::{Manager, RunEvent, State};
use tokio::sync::Notify;

#[tauri::command]
async fn deps_estado(deps: State<'_, Arc<Deps>>) -> Result<EstadoDeps, String> {
    Ok(deps.estado().await)
}

#[tauri::command]
fn deps_preparar(deps: State<'_, Arc<Deps>>) {
    deps.inner().iniciar();
}

// Lê os dados do link (com capítulos). Playlist e canal entram na T14 (hoje: --no-playlist).
#[tauri::command]
async fn analisar(url: String, navegador: String, dados: State<'_, Dados>) -> Result<Analise, String> {
    // Só com CLSAVE_TESTE=1: lê um info.json local em vez de consultar o site (testes sem internet).
    if let Some(arquivo) = url.strip_prefix("infojson:").filter(|_| dados::modo_teste()) {
        let b = std::fs::read(arquivo).map_err(|_| "link".to_string())?;
        let v: serde_json::Value = serde_json::from_slice(&b).map_err(|_| "link".to_string())?;
        return Ok(analise::extrair(&v));
    }
    let deno = dados.deno();
    let rodar = |args: Vec<String>, alvo: String| {
        let mut a = args;
        a.extend(args_js(if deno.is_file() { Some(deno.as_path()) } else { None }));
        if navegador != "nenhum" && !navegador.is_empty() {
            a.extend(["--cookies-from-browser".into(), navegador.clone()]);
        }
        a.extend(["--".into(), alvo]);
        let exe = dados.ytdlp();
        async move {
            let out = processo::comando(&exe).args(&a).kill_on_drop(true).output().await.map_err(|_| "deps_bloqueado".to_string())?;
            if !out.status.success() {
                return Err(erros::traduzir(&String::from_utf8_lossy(&out.stderr)));
            }
            serde_json::from_slice::<serde_json::Value>(&out.stdout).map_err(|e| e.to_string())
        }
    };
    let base = |extra: &[&str]| -> Vec<String> {
        let mut a: Vec<String> = vec!["--dump-single-json".into(), "--no-warnings".into(), "--encoding".into(), "utf-8".into()];
        a.extend(extra.iter().map(|x| x.to_string()));
        a
    };
    // Playlist e canal (T14 e T16): lista rasa, até 200 itens. Link de um vídeo do YouTube pula essa etapa.
    if !analise::eh_video_youtube(&url) {
        let (alvo, canal) = analise::ajustar_canal(&url);
        if let Ok(v) = rodar(base(&["--flat-playlist", "-I", ":200"]), alvo.clone()).await {
            if let Some(l) = analise::extrair_lista(&v, &dados.ler_arquivados(), canal) {
                return Ok(l);
            }
            // Não é lista: um vídeo direto já veio completo; uma lista de um item só precisa da análise normal.
            if v["_type"].as_str() != Some("playlist") && v["_type"].as_str() != Some("multi_video") {
                return Ok(analise::extrair(&v));
            }
        }
    }
    let v = rodar(base(&["--no-playlist"]), url).await?;
    Ok(analise::extrair(&v))
}

// Dados de um arquivo do computador (ferramentas): duração, tamanho do quadro e capítulos, pelo ffprobe do app.
#[tauri::command]
async fn info_arquivo(caminho: String, dados: State<'_, Dados>) -> Result<serde_json::Value, String> {
    let s = ferramentas::sondar(&dados.ffmpeg_dir().join("ffprobe.exe"), std::path::Path::new(&caminho)).await?;
    Ok(serde_json::json!({
        "duracao": s.duracao, "largura": s.largura, "altura": s.altura,
        "capitulos": s.capitulos, "tem_video": s.tem_video, "tem_audio": s.tem_audio,
    }))
}

#[tauri::command]
fn historico_listar(busca: String, limite: usize, dados: State<'_, Dados>) -> Vec<historico::ItemHistorico> {
    historico::listar(&dados, &busca, limite)
}
#[tauri::command]
fn historico_remover(id: i64, dados: State<'_, Dados>) {
    historico::remover(&dados, id)
}
#[tauri::command]
fn historico_limpar(dados: State<'_, Dados>) {
    historico::limpar(&dados)
}
// "Baixar de novo": entra na fila de novo com o mesmo pedido (sem agendamento).
#[tauri::command]
fn baixar_de_novo(id: i64, dados: State<'_, Dados>, fila: State<'_, Arc<Fila>>) -> Result<Vec<u64>, String> {
    let item = historico::achar(&dados, id).ok_or("nao_achei")?;
    Ok(fila.enfileirar(vec![item.pedido]))
}

#[tauri::command]
fn modo_teste() -> bool {
    dados::modo_teste()
}

#[tauri::command]
fn enfileirar(pedidos: Vec<Pedido>, fila: State<'_, Arc<Fila>>) -> Vec<u64> {
    fila.enfileirar(pedidos)
}
#[tauri::command]
fn listar_jobs(fila: State<'_, Arc<Fila>>) -> Vec<JobVisao> {
    fila.listar()
}
#[tauri::command]
fn pausar(id: u64, fila: State<'_, Arc<Fila>>) -> Result<(), String> {
    fila.pausar(id)
}
#[tauri::command]
fn retomar(id: u64, fila: State<'_, Arc<Fila>>) -> Result<(), String> {
    fila.retomar(id)
}
#[tauri::command]
fn cancelar(id: u64, fila: State<'_, Arc<Fila>>) -> Result<(), String> {
    fila.cancelar(id)
}
#[tauri::command]
fn remover(id: u64, fila: State<'_, Arc<Fila>>) -> Result<(), String> {
    fila.remover(id)
}
#[tauri::command]
fn limpar_concluidos(fila: State<'_, Arc<Fila>>) {
    fila.limpar_concluidos()
}
#[tauri::command]
fn configurar_fila(limite: u8, velocidade: String, fila: State<'_, Arc<Fila>>) {
    fila.configurar(limite, velocidade)
}

// Atualização manual (↻). O Windows trava o exe em uso, então não roda com download ativo.
#[tauri::command]
async fn atualizar_ytdlp(deps: State<'_, Arc<Deps>>, fila: State<'_, Arc<Fila>>) -> Result<String, String> {
    if !fila.travar_atualizacao() {
        return Err("ocupado".into());
    }
    let r = deps.atualizar().await;
    fila.atualizando.store(false, std::sync::atomic::Ordering::SeqCst);
    fila.acorda.notify_one();
    r
}

#[tauri::command]
fn pasta_padrao() -> String {
    dados::pasta_downloads()
}

#[tauri::command]
fn mostrar_na_pasta(caminho: String) {
    let caminho = caminho.replace('/', "\\");
    let _ = std::process::Command::new("explorer.exe").raw_arg(format!("/select,\"{}\"", caminho)).spawn();
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .setup(|app| {
            let dados = Dados::novo(app.handle());
            let acorda = Arc::new(Notify::new());
            let deps = Arc::new(Deps::novo(app.handle().clone(), dados.clone(), acorda.clone()));
            let fila = Arc::new(Fila::novo(app.handle().clone(), dados.clone(), deps.clone(), acorda));
            app.manage(dados);
            app.manage(deps.clone());
            fila.restaurar();
            app.manage(fila.clone());
            tauri::async_runtime::spawn(fila.clone().laco());
            tauri::async_runtime::spawn(deps::vigiar(deps.clone(), fila));
            // A janela abre na hora; o primeiro uso baixa as dependências em segundo plano (D6).
            if !deps.pronto() {
                deps.iniciar();
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            deps_estado, deps_preparar, analisar, enfileirar, listar_jobs, pausar, retomar, cancelar, remover,
            limpar_concluidos, configurar_fila, atualizar_ytdlp, pasta_padrao, mostrar_na_pasta, info_arquivo, modo_teste, historico_listar, historico_remover, historico_limpar, baixar_de_novo
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application");
    app.run(|app, evento| {
        if let RunEvent::Exit = evento {
            let fila = app.state::<Arc<Fila>>();
            fila.pausar_tudo_ao_sair();
            fila.matar_todos();
        }
    });
}
