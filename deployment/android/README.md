# Persistent staging signing identity

The standalone APK build requires `wson-staging-signing.json` in this directory. It is an **AES-256-GCM encrypted PKCS12 keystore**, not a plaintext secret. Its stable password lives only in the GitHub `staging` environment secret `WSON_ANDROID_SIGNING_PASSWORD`.

The Codex GitHub integration can read the repository, but currently returns HTTP 403 for environment/secret administration. No signing secret or identity was provisioned automatically. Complete this browser-only setup:

1. GitHub repository **Settings → Environments → New environment → staging**. Restrict deployment branches to `feature/wson-foundation`. If it was automatically created by Actions, edit its protections instead of replacing it.
2. Add environment secret **WSON_ANDROID_SIGNING_PASSWORD**, using a password manager to generate a random value of at least 32 characters. Keep a private backup; never put its value in Git, chat or an artifact.
3. In **Actions**, open **WSON initialize staging signing (once)** for the feature branch and rerun its initial failed push run, or use Run workflow if available. The workflow exists only on this branch; GitHub may hide manual dispatch until a workflow is on the default branch. Rerunning its existing push run avoids merging unrelated work into main.
4. Download the **encrypted-wson-staging-signing** artifact. Extract the ZIP using your browser/phone/PC file manager. Only the encrypted JSON is exported; the raw keystore is removed on the runner.
5. In GitHub's file browser, open `deployment/android` on **feature/wson-foundation**, choose **Add file → Upload files**, and upload the extracted `wson-staging-signing.json`. Commit to this branch. This triggers the standalone APK workflow once hosting is activated.

No terminal or local development setup is needed. Do not regenerate this identity after publishing APKs, and do not change the password secret without a deliberate re-encryption/rotation process. Android accepts in-place updates only with the same package and signing certificate. Back up the encrypted file (Git provides a copy) and the password separately. No store/production signing identity is created here.
