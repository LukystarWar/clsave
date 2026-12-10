// Histórico de downloads concluídos (T25): historico.json, mais novo primeiro, até 1000 itens (D16).
use crate::dados::Dados;
use crate::pedido::Pedido;
use serde::{Deserialize, Serialize};

const LIMITE: usize = 1000;
static TRAVA: std::sync::Mutex<()> = std::sync::Mutex::new(());

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ItemHistorico {
    pub id: i64, // instante da conclusão em ms (único na prática; repetido ganha +1)
    pub titulo: String,
    pub origem: String,
    pub arquivos: Vec<String>,
    pub quando: i64,
    pub pedido: Pedido,
}

// Minúsculas e sem acento, para a busca achar "Página" digitando "pagina" ou "PAGINA".
pub fn dobrar(s: &str) -> String {
    s.chars()
        .map(|c| match c.to_lowercase().next().unwrap_or(c) {
            'á' | 'à' | 'â' | 'ã' | 'ä' | 'å' => 'a',
            'é' | 'è' | 'ê' | 'ë' => 'e',
            'í' | 'ì' | 'î' | 'ï' => 'i',
            'ó' | 'ò' | 'ô' | 'õ' | 'ö' => 'o',
            'ú' | 'ù' | 'û' | 'ü' => 'u',
            'ç' => 'c',
            'ñ' => 'n',
            x => x,
        })
        .collect()
}

fn ler(d: &Dados) -> Vec<ItemHistorico> {
    serde_json::from_value(crate::dados::ler_json(&d.historico())).unwrap_or_default()
}
fn gravar(d: &Dados, v: &[ItemHistorico]) {
    let _ = crate::dados::gravar_json(&d.historico(), &serde_json::to_value(v).unwrap_or_default());
}

pub fn adicionar(d: &Dados, mut item: ItemHistorico) {
    let _g = TRAVA.lock().unwrap_or_else(|e| e.into_inner());
    let mut v = ler(d);
    while v.iter().any(|x| x.id == item.id) {
        item.id += 1;
    }
    v.insert(0, item);
    v.truncate(LIMITE);
    gravar(d, &v);
}

pub fn listar(d: &Dados, busca: &str, limite: usize) -> Vec<ItemHistorico> {
    let _g = TRAVA.lock().unwrap_or_else(|e| e.into_inner());
    let b = dobrar(busca.trim());
    ler(d).into_iter().filter(|x| b.is_empty() || dobrar(&x.titulo).contains(&b) || dobrar(&x.origem).contains(&b)).take(limite.max(1)).collect()
}

pub fn achar(d: &Dados, id: i64) -> Option<ItemHistorico> {
    let _g = TRAVA.lock().unwrap_or_else(|e| e.into_inner());
    ler(d).into_iter().find(|x| x.id == id)
}

pub fn remover(d: &Dados, id: i64) {
    let _g = TRAVA.lock().unwrap_or_else(|e| e.into_inner());
    let v: Vec<_> = ler(d).into_iter().filter(|x| x.id != id).collect();
    gravar(d, &v);
}

pub fn limpar(d: &Dados) {
    let _g = TRAVA.lock().unwrap_or_else(|e| e.into_inner());
    gravar(d, &[]);
}

#[cfg(test)]
mod testes {
    use super::*;
    use std::path::PathBuf;

    fn item(id: i64, titulo: &str, origem: &str) -> ItemHistorico {
        ItemHistorico { id, titulo: titulo.into(), origem: origem.into(), arquivos: vec![], quando: id, pedido: Pedido::default() }
    }

    #[test]
    fn busca_sem_acento_nem_maiuscula() {
        assert_eq!(dobrar("Ação ÇÃO Ñandú"), "acao cao nandu");
        let d = Dados(PathBuf::from(std::env::temp_dir().join("clsave-teste-hist")));
        let _ = std::fs::remove_dir_all(&d.0);
        adicionar(&d, item(1, "Página de teste", "http://x/pagina.html"));
        adicionar(&d, item(2, "item1", "http://x/item1.mp4"));
        assert_eq!(listar(&d, "", 10).len(), 2);
        assert_eq!(listar(&d, "", 10)[0].id, 2); // mais novo primeiro
        assert_eq!(listar(&d, "PAGINA", 10).len(), 1);
        assert_eq!(listar(&d, "x/item", 10).len(), 1); // também pela origem
        assert_eq!(listar(&d, "zzz", 10).len(), 0);
        assert_eq!(listar(&d, "", 1).len(), 1);
        adicionar(&d, item(2, "repetido", "o"));
        assert_eq!(listar(&d, "", 10).len(), 3);
        remover(&d, 1);
        assert!(achar(&d, 1).is_none());
        limpar(&d);
        assert!(listar(&d, "", 10).is_empty());
        let _ = std::fs::remove_dir_all(&d.0);
    }
}
