# Signing desktop installers

The ordinary installer workflow continues to make unsigned test packages. The **Build signed desktop installers** workflow is a separate, manual run. It builds only from `main`, requires signing credentials, and does not publish a GitHub Release. It does not upload a platform artifact unless the signature checks pass.

Add the following under [Settings → Secrets and variables → Actions](https://github.com/jhaa2k/pvc-id-card-studio/settings/secrets/actions) on the repository. Never commit keys, upload them as artifacts, or paste them into chat.

## Windows x64 (choose one method)

**Microsoft Trusted Signing (Azure):** use a public-trust signing profile for the publisher. Give the CI service principal access to sign under that profile.

| GitHub location | Names |
|---|---|
| Actions secrets | `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET` |
| Actions variables | `AZURE_SIGNING_ENDPOINT`, `AZURE_SIGNING_ACCOUNT`, `AZURE_SIGNING_PROFILE`, `AZURE_SIGNING_PUBLISHER` |

Set the publisher to the certificate's exact common name. Set the endpoint to the region-specific Trusted Signing endpoint for that account.

**Signing certificate (if your provider permits an exportable private key):** set `WIN_CSC_LINK` to the one-line base64 code-signing PFX and `WIN_CSC_KEY_PASSWORD` to its password. If both are set, the workflow chooses this method. A token-backed certificate that cannot be exported needs separate provider integration; do not copy the key out of a token.

The workflow verifies a valid, timestamped Authenticode signature on the installer and application. A valid signature does not guarantee immediate SmartScreen reputation.

## macOS Intel and Apple Silicon

| Actions secret | Value |
|---|---|
| `MAC_CSC_LINK` | One-line base64 Developer ID Application `.p12` **including its private key** |
| `MAC_CSC_KEY_PASSWORD` | The password used to export the `.p12` |
| `APPLE_API_KEY_BASE64` | One-line base64 App Store Connect team API key `.p8` authorized for notarization |
| `APPLE_API_KEY_ID` | That API key's ID |
| `APPLE_API_ISSUER` | App Store Connect API issuer UUID |

The workflow signs and notarizes the app, signs and submits the DMG, then validates the stapled tickets on both. A Mac App Store distribution certificate is not a substitute for Developer ID Application.

To encode a key or certificate without line breaks, use `openssl base64 -A -in path/to/file` locally, then add its output directly to the relevant GitHub secret. On PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes('C:\path\to\file'))`. Base64 is not encryption; treat that output as the private key.

## Run and retrieve packages

Open [GitHub Actions](https://github.com/jhaa2k/pvc-id-card-studio/actions), choose **Build signed desktop installers**, select **Run workflow**, and leave the branch set to `main`. Choose **all**, **windows**, or **macos**. Download artifacts from that exact run. Existing unsigned artifacts are unchanged.

References: [Windows signing](https://www.electron.build/v26/docs/features/code-signing/code-signing-win/) and [macOS notarization](https://www.electron.build/v26/docs/features/code-signing/notarization/).
