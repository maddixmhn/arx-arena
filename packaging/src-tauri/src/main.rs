#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use sha2::{Digest, Sha256};
use std::io::Write;

fn matches_digest(data: &[u8], expected: &str) -> bool {
    format!("{:x}", Sha256::digest(data)) == expected
}

#[tauri::command]
async fn install(url: String, digest: String) -> Result<(), ()> {
    let file = env!("ARENA_FILE");
    let path = url.strip_prefix("https://github.com/maddixmhn/arx-arena/releases/download/v").ok_or(())?;
    let (version, name) = path.split_once('/').ok_or(())?;
    if name != file || !version.split('.').all(|n| n.parse::<u32>().is_ok()) {
        return Err(());
    }
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(180)).build().map_err(|_| ())?;
    let mut response = client.get(url).send().await.map_err(|_| ())?
        .error_for_status().map_err(|_| ())?;
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|_| ())? {
        if bytes.len() + chunk.len() > 512 * 1024 * 1024 { return Err(()); }
        bytes.extend_from_slice(&chunk);
    }
    if !matches_digest(&bytes, &digest) { return Err(()); }
    let dir = tempfile::Builder::new().prefix("arena-").tempdir().map_err(|_| ())?;
    let target = dir.path().join(file);
    std::fs::File::create_new(&target).and_then(|mut f| f.write_all(&bytes)).map_err(|_| ())?;
    let _ = dir.keep();
    open::that(target).map_err(|_| ())
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![install])
        .run(tauri::generate_context!())
        .expect("Arena failed to start");
}

#[cfg(test)]
mod tests {
    #[test]
    fn checksum() {
        let hash = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
        assert!(super::matches_digest(b"abc", hash));
        assert!(!super::matches_digest(b"abd", hash));
    }
}
