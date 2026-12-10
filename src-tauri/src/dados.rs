// Pastas e arquivos de dados do app (D4) e variáveis de teste (D5).
use serde_json::Value;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

#[derive(Clone)]
pub struct Dados(pub PathBuf);

impl Dados {
    // CLSAVE_DADOS troca a pasta de dados (testes); sem ela vale %LOCALAPPDATA%\com.castrolabs.clsave.
    pub fn novo(app: &AppHandle) -> Dados {
        if let Ok(p) = std::env::var("CLSAVE_DADOS") {
            if !p.trim().is_empty() {
                return Dados(PathBuf::from(p));
            }
        }
        Dados(app.path().app_local_data_dir().unwrap_or_else(|_| PathBuf::from(".")))
    }
    pub fn bin(&self) -> PathBuf {
        self.0.join("bin")
    }
    pub fn ytdlp(&self) -> PathBuf {
        self.bin().join("yt-dlp.exe")
    }
    pub fn deno(&self) -> PathBuf {
        self.bin().join("deno").join("deno.exe")
    }
    pub fn ffmpeg_dir(&self) -> PathBuf {
        self.bin().join("ffmpeg")
    }
    pub fn ffmpeg_exe(&self) -> PathBuf {
        self.ffmpeg_dir().join("ffmpeg.exe")
    }
    pub fn versoes(&self) -> PathBuf {
        self.bin().join("versoes.json")
    }
    // Pasta temporária de um trabalho: guarda o .part e permite retomar (M4). Tem de ser absoluta.
    pub fn tmp(&self, id: u64) -> PathBuf {
        self.0.join("tmp").join(id.to_string())
    }
}

// CLSAVE_FONTE_DEPS troca a base de download das dependências (mesmos nomes de arquivo).
pub fn fonte_deps() -> Option<String> {
    std::env::var("CLSAVE_FONTE_DEPS").ok().map(|s| s.trim().trim_end_matches('/').to_string()).filter(|s| !s.is_empty())
}

// CLSAVE_TESTE=1 libera a origem `infojson:<caminho>` (testes sem internet). Sem a variável, nada muda.
pub fn modo_teste() -> bool {
    std::env::var("CLSAVE_TESTE").map(|v| v.trim() == "1").unwrap_or(false)
}

// "Só novos" (T15): uma chave por linha ("<extrator> <id>"), gravada quando um item termina.
impl Dados {
    pub fn historico(&self) -> PathBuf {
        self.0.join("historico.json")
    }
    pub fn fila_json(&self) -> PathBuf {
        self.0.join("fila.json")
    }
    pub fn so_novos(&self) -> PathBuf {
        self.0.join("so-novos.txt")
    }
    pub fn ler_arquivados(&self) -> std::collections::HashSet<String> {
        std::fs::read_to_string(self.so_novos()).map(|t| t.lines().map(|l| l.trim().to_string()).filter(|l| !l.is_empty()).collect()).unwrap_or_default()
    }
    pub fn anotar_arquivado(&self, chave: &str) {
        use std::io::Write;
        // Dois itens podem terminar juntos: um por vez, e a linha inteira numa gravação só.
        static TRAVA: std::sync::Mutex<()> = std::sync::Mutex::new(());
        let _g = TRAVA.lock().unwrap_or_else(|e| e.into_inner());
        if chave.trim().is_empty() || self.ler_arquivados().contains(chave.trim()) {
            return;
        }
        let _ = std::fs::create_dir_all(&self.0);
        if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(self.so_novos()) {
            let _ = f.write_all(format!("{}\n", chave.trim()).as_bytes());
        }
    }
}

pub fn pasta_downloads() -> String {
    format!("{}\\Downloads", std::env::var("USERPROFILE").unwrap_or_default())
}

// Grava por inteiro em .tmp e renomeia, para nunca deixar um JSON pela metade.
pub fn gravar_json(caminho: &Path, valor: &Value) -> std::io::Result<()> {
    if let Some(pai) = caminho.parent() {
        std::fs::create_dir_all(pai)?;
    }
    let tmp = caminho.with_extension("json.tmp");
    std::fs::write(&tmp, serde_json::to_vec_pretty(valor).unwrap_or_default())?;
    std::fs::rename(tmp, caminho)
}

pub fn ler_json(caminho: &Path) -> Value {
    std::fs::read(caminho).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or(Value::Null)
}

pub fn agora_ms() -> i64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as i64).unwrap_or(0)
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn caminhos_ficam_dentro_da_pasta_de_dados() {
        let d = Dados(PathBuf::from(r"C:\x\dados"));
        assert_eq!(d.ytdlp(), PathBuf::from(r"C:\x\dados\bin\yt-dlp.exe"));
        assert_eq!(d.deno(), PathBuf::from(r"C:\x\dados\bin\deno\deno.exe"));
        assert_eq!(d.ffmpeg_dir(), PathBuf::from(r"C:\x\dados\bin\ffmpeg"));
        assert_eq!(d.tmp(7), PathBuf::from(r"C:\x\dados\tmp\7"));
        assert!(d.tmp(7).is_absolute());
    }

    #[test]
    fn json_grava_e_le() {
        let pasta = std::env::temp_dir().join("clsave-teste-json");
        let arq = pasta.join("a.json");
        gravar_json(&arq, &serde_json::json!({"a": 1})).unwrap();
        assert_eq!(ler_json(&arq)["a"], 1);
        assert!(!pasta.join("a.json.tmp").exists());
        let _ = std::fs::remove_dir_all(pasta);
    }

    #[test]
    fn so_novos_grava_sem_repetir() {
        let d = Dados(std::env::temp_dir().join("clsave-teste-sonovos"));
        let _ = std::fs::remove_dir_all(&d.0);
        assert!(d.ler_arquivados().is_empty());
        d.anotar_arquivado("generic i1");
        d.anotar_arquivado("generic i1");
        d.anotar_arquivado("generic i3");
        d.anotar_arquivado("  ");
        assert_eq!(d.ler_arquivados().len(), 2);
        assert_eq!(std::fs::read_to_string(d.so_novos()).unwrap().lines().count(), 2);
        let _ = std::fs::remove_dir_all(&d.0);
    }
}
