use std::process::Command;

/// The commit the app is built from and its day, for the window About.
fn git(args: &[&str]) -> String {
    Command::new("git").args(args).output().ok().filter(|o| o.status.success()).and_then(|o| String::from_utf8(o.stdout).ok()).map(|s| s.trim().to_owned()).unwrap_or_default()
}

fn main() {
    println!("cargo:rustc-env=KROAK_COMMIT={}", git(&["rev-parse", "--short=7", "HEAD"]));
    println!("cargo:rustc-env=KROAK_BUILT={}", git(&["log", "-1", "--format=%cs"]));
    println!("cargo:rerun-if-env-changed=GITHUB_SHA");
    for f in ["../.git/HEAD", "../.git/logs/HEAD"] {
        if std::path::Path::new(f).exists() {
            println!("cargo:rerun-if-changed={f}");
        }
    }
    tauri_build::build()
}
