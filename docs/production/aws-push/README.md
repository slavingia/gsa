# Send alerts through AWS

[`template.yaml`](template.yaml) sets up [AWS End User Messaging Push](https://docs.aws.amazon.com/push-notifications/latest/userguide/what-is-service.html), which passes alerts to Apple and Google. The login server already knows how to use it ([identity-idp#14293](https://github.com/GSA-TTS/identity-idp/pull/14293)). Nobody has deployed this template, and no alert has reached a real phone.

It makes one push app, its Apple and Google channels, and one role that can only send. Apple and Google can be added at different times.

## What you need

| From | What | Who can get it |
| --- | --- | --- |
| Apple | An APNs key (`.p8`), its Key ID, the Team ID and the app's bundle ID | An Admin or the Account Holder of the Apple developer account |
| Google | A service account JSON file with the Firebase Cloud Messaging API role | An owner of the Firebase project |
| AWS | The ARN of the role the login server runs as, and permission to deploy | Whoever runs the login server |

[alerts-owner-checklist.md](../alerts-owner-checklist.md) has the steps in Apple's and Google's sites.

## Set it up

1. Store each key as a secret, straight from its file. Don't paste a key into a chat, a ticket or this repository.

   ```sh
   aws secretsmanager create-secret --name login-app-apns-key --secret-string file://AuthKey.p8
   aws secretsmanager create-secret --name login-app-fcm-key --secret-string file://service-account.json
   ```

2. Deploy, with the two secret ARNs that step 1 printed. Leave out the Apple or Google lines to skip that one.

   ```sh
   aws cloudformation deploy --stack-name login-app-push --capabilities CAPABILITY_IAM \
     --template-file docs/production/aws-push/template.yaml \
     --parameter-overrides SenderRoleArn=... ExternalId=... \
       AppleKeySecretArn=... AppleKeyId=... AppleTeamId=... AppleBundleId=... \
       GoogleServiceAccountSecretArn=...
   ```

3. Allow the server's own role to call `sts:AssumeRole` on the new role.
4. Copy the stack's `ServerConfig` output into `native_app_push_pinpoint_config`. Set `native_app_push_adapter` to `pinpoint` and `native_app_push_enabled` to `true`.
5. Delete the key files from your computer. Then try [every check on a real phone](../alerts-owner-checklist.md#on-real-phones-before-release).

## Good to know

- **Use a test account first.** The template hasn't been deployed.
- **The name Pinpoint is still in the API.** Amazon Pinpoint ended on October 30, 2026, but AWS says [push through this API isn't affected](https://docs.aws.amazon.com/pinpoint/latest/userguide/migrate.html). `cfn-lint` still warns (W3696) about these resource types. If CloudFormation refuses them, make the app and channels in the End User Messaging console and keep only the role.
- **Login.gov's own AWS accounts use Terraform.** There, this template is a guide to what to add, not something to deploy beside it.
- **To change a key,** update the secret, then change a parameter such as `AppleKeyId`. CloudFormation doesn't notice a new secret value by itself.
