# Connect Zoom

Hosts can connect Zoom in **Meeting settings > More options**. While Zoom is
connected, each new booking gets its own Zoom meeting. The link goes in the
calendar event's location and notes, the guest confirmation page and the
reminder emails. Moving a booking moves the Zoom meeting, and cancelling it
deletes the Zoom meeting. A page with a Location set (in person or by phone)
keeps using that location and gets no video link.

The Zoom row stays hidden until the deployment has a Zoom app.

## Create the Zoom app

1. Sign in at the [Zoom App Marketplace](https://marketplace.zoom.us) and
   choose **Develop > Build App > General App**, managed by users.
2. Under **Basic Information**, set the OAuth redirect URL to
   `<backend.apiUrl>/zoom/callback`, for example
   `https://www.compasscalendar.com/api/zoom/callback`. Add the same URL to
   the OAuth allow list.
3. Under **Scopes**, add `user:read:user`, `meeting:write:meeting`,
   `meeting:update:meeting` and `meeting:delete:meeting`.
4. Under **Features > Access**, copy the **Secret Token**. Set the
   deauthorization notification endpoint URL to
   `<backend.apiUrl>/zoom/webhook`. Zoom signs those notifications with the
   Secret Token.
5. Copy the app's **Client ID** and **Client Secret**.

Hosts outside your own Zoom account can connect only after Zoom approves the
app for the Marketplace.

## Configure Compass

```yaml
zoom:
  clientId: REPLACE_WITH_ZOOM_CLIENT_ID
  clientSecret: REPLACE_WITH_ZOOM_CLIENT_SECRET
  webhookSecretToken: REPLACE_WITH_ZOOM_WEBHOOK_SECRET_TOKEN
  hostEmails: ["*"]
```

`hostEmails` sets which hosts see Zoom in Meeting settings, by account email.
Use `"*"` for every host. Leave it empty to hide Zoom. Until Zoom approves the
app, only users in the app's own Zoom account can connect, so list just them.
A host who already connected keeps Zoom either way.

Zoom also needs `sync.credentialEncryptionKey`, which seals the Zoom tokens
at rest. The hosted deploy writes this block from the `ZOOM_CLIENT_ID`
and `ZOOM_HOST_EMAILS` (comma-separated) variables and the
`ZOOM_CLIENT_SECRET` and `ZOOM_WEBHOOK_SECRET_TOKEN` secrets of each GitHub
Environment.
