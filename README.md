# Brightday

A lightweight family task and points PWA. Create a child profile, assign tasks with a good-point reward, and mark a task complete to add its reward exactly once. Good and bad points can also be recorded manually with a note.

## Run it

Serve this folder from a local web server (service workers require HTTPS or localhost). For example:

```sh
python -m http.server 8000
```

Open `http://localhost:8000` on a computer or on the same network. For iPhone installation, publish the folder on an HTTPS host, open its URL in Safari, tap **Share**, then **Add to Home Screen**. The app shell is cached for offline use.

Family data is stored in this browser on this device; it is not synced to a server. Clearing Safari website data removes it.
