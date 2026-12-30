# Folio on Oracle Cloud

For an existing Always Free eligible Ubuntu ARM64 VM with Docker Engine and the Docker Compose v2 plugin. Check the Always Free badge and current usage before provisioning. The configuration does not create cloud resources.

1. Point a dedicated DNS hostname to the VM. Allow HTTP and HTTPS on TCP 80 and 443 in both OCI and the host firewall. Restrict SSH to your own IP. Port 3000 stays internal. Allow the VM's outbound IP in MongoDB Atlas.
2. Clone the studio-update branch using an account with read access. Run the commands below from the repository root. Keep secrets out of the checkout.

```bash
sudo install -d -m 700 /etc/folio
sudo touch /etc/folio/studio.env
sudo chmod 600 /etc/folio/studio.env
sudoedit /etc/folio/studio.env
```

3. Populate the file with the production MONGODB_URI and the **same APP_KEY** as Render. Replacing that key would break access to encrypted records. Copy any required photo storage, Gemini and Etsy settings. Use single quotes for literal values containing dollar signs. Set ETSY_LIVE=false for the initial smoke test. APP_ORIGIN is supplied by Compose. Do not start competing jobs against a shared production database.
4. Replace the example host below with your DNS hostname. Caddy obtains a certificate when DNS and inbound access are ready.

```bash
export FOLIO_DOMAIN=folio.example.com
sudo env FOLIO_DOMAIN="$FOLIO_DOMAIN" docker compose -f deploy/oci/compose.yaml config --quiet
sudo env FOLIO_DOMAIN="$FOLIO_DOMAIN" docker compose -f deploy/oci/compose.yaml up -d --build --wait
curl --fail --show-error "https://$FOLIO_DOMAIN/api/health"
```

5. Check the login page and existing account, verify a test draft and register the additional Etsy redirect URI https://YOUR_HOST/api/callback if using OAuth. Health alone does not verify database access. Keep the old Render service and redirect URI until the new site has passed checks. For rollback use the same Compose command with stop in place of up -d --build --wait. Keep the TLS volumes.
