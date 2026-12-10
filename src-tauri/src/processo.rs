// Processos externos: comando sem janela, leitura das linhas do yt-dlp e encerramento da árvore de processos.
use std::path::Path;
use tokio::process::Command;

const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Debug, PartialEq)]
pub enum Linha {
    Titulo(String),
    Progresso { pct: f32, velocidade: String, restante: String },
    Arquivo(String),
    Etapa(&'static str),
    Outra,
}

pub fn interpretar(linha: &str) -> Linha {
    if let Some(r) = linha.strip_prefix("P|") {
        let p: Vec<&str> = r.split('|').collect();
        if p.len() >= 3 {
            if let Ok(pct) = p[0].trim().trim_end_matches('%').trim().parse::<f32>() {
                return Linha::Progresso { pct, velocidade: p[1].trim().into(), restante: p[2].trim().into() };
            }
        }
        Linha::Outra
    } else if let Some(t) = linha.strip_prefix("T|") {
        Linha::Titulo(t.trim().to_string())
    } else if let Some(f) = linha.strip_prefix("F|") {
        Linha::Arquivo(f.trim().to_string())
    } else if linha.starts_with("[Merger]") {
        Linha::Etapa("juntar")
    } else if linha.starts_with("[VideoRemuxer]") || linha.starts_with("[ExtractAudio]") || linha.starts_with("[VideoConvertor]") {
        Linha::Etapa("converter")
    } else if linha.starts_with("[EmbedSubtitle]") || linha.starts_with("[EmbedThumbnail]") || linha.starts_with("[Metadata]") {
        Linha::Etapa("incluir")
    } else {
        Linha::Outra
    }
}

pub fn comando(exe: &Path) -> Command {
    let mut c = Command::new(exe);
    c.creation_flags(CREATE_NO_WINDOW);
    c
}

// O yt-dlp.exe abre um processo filho (PyInstaller) e o ffmpeg: /T mata a árvore toda (M3).
// Se o filho nasce entre a leitura da árvore e a morte da raiz, ele fica órfão (o PID da raiz continua como
// "pai" dele). Por isso, depois do taskkill, uma varredura em segundo plano repete a busca por filhos
// yt-dlp.exe e ffmpeg.exe desse PID por alguns segundos.
pub fn matar_arvore(pid: u32) {
    taskkill(pid);
    std::thread::spawn(move || {
        for _ in 0..8 {
            std::thread::sleep(std::time::Duration::from_millis(400));
            matar_orfaos(pid);
        }
    });
}

fn taskkill(pid: u32) {
    use std::os::windows::process::CommandExt;
    let _ = std::process::Command::new("taskkill")
        .args(["/PID", &pid.to_string(), "/T", "/F"])
        .creation_flags(CREATE_NO_WINDOW)
        .output();
}

// Só mexe em processos com nome yt-dlp.exe ou ffmpeg.exe (o PID da raiz pode ter sido reaproveitado).
fn matar_orfaos(pai: u32) {
    use std::os::windows::process::CommandExt;
    let roteiro = format!(
        "function k($p){{ Get-CimInstance Win32_Process -Filter \"ParentProcessId=$p\" | ForEach-Object {{ k $_.ProcessId; if ($_.Name -in 'yt-dlp.exe','ffmpeg.exe') {{ Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }} }} }}; k {}",
        pai
    );
    let _ = std::process::Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", &roteiro])
        .creation_flags(CREATE_NO_WINDOW)
        .output();
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn progresso() {
        assert_eq!(
            interpretar("P|  0.4%| 189KiB/s|00:01"),
            Linha::Progresso { pct: 0.4, velocidade: "189KiB/s".into(), restante: "00:01".into() }
        );
        assert_eq!(
            interpretar("P| 62.4%|1.2MiB/s|00:03|1024|264556"),
            Linha::Progresso { pct: 62.4, velocidade: "1.2MiB/s".into(), restante: "00:03".into() }
        );
        assert_eq!(interpretar("P|N/A|N/A|N/A"), Linha::Outra);
    }

    #[test]
    fn titulo_e_arquivo_com_acento() {
        assert_eq!(interpretar("T|Ação ✓ 日本"), Linha::Titulo("Ação ✓ 日本".into()));
        assert_eq!(interpretar(r"F|C:\Users\x\Ação ✓ 日本.mp4"), Linha::Arquivo(r"C:\Users\x\Ação ✓ 日本.mp4".into()));
    }

    #[test]
    fn etapas() {
        assert_eq!(interpretar("[Merger] Merging formats into \"a.mp4\""), Linha::Etapa("juntar"));
        assert_eq!(interpretar("[VideoRemuxer] Remuxing video"), Linha::Etapa("converter"));
        assert_eq!(interpretar("[download] 100% of 1MiB"), Linha::Outra);
    }
}
