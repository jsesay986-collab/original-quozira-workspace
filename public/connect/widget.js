(function () {
  "use strict";

  var script = document.currentScript;
  if (!script || !script.dataset.widgetId) return;

  var widgetId = script.dataset.widgetId;
  var apiBase;
  try {
    apiBase = new URL(script.src).origin;
  } catch {
    return;
  }
  if (!/^[0-9a-f-]{36}$/i.test(widgetId)) return;

  function start() {
    if (!document.body || document.getElementById("quozira-connect-" + widgetId)) {
      return;
    }

    var host = document.createElement("div");
    host.id = "quozira-connect-" + widgetId;
    var shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML =
      '<style>' +
      ':host{all:initial;font-family:Arial,sans-serif;color:#10243a}' +
      '*{box-sizing:border-box}' +
      '.launcher{position:fixed;right:24px;bottom:24px;z-index:2147483000;border:0;border-radius:999px;background:#075e68;color:#fff;padding:14px 20px;font:600 15px Arial,sans-serif;box-shadow:0 8px 24px #10243a38;cursor:pointer}' +
      '.panel{position:fixed;right:24px;bottom:84px;z-index:2147483000;display:flex;flex-direction:column;width:min(360px,calc(100vw - 32px));height:min(520px,calc(100vh - 112px));overflow:hidden;border:1px solid #d5e0e6;border-radius:16px;background:#fff;box-shadow:0 12px 40px #10243a38}' +
      '.panel[hidden]{display:none}' +
      '.header{padding:16px 18px;background:#075e68;color:#fff}' +
      '.title{margin:0;font-size:16px;font-weight:700}' +
      '.intro{margin:5px 0 0;font-size:13px;line-height:1.4;color:#e3f3f2}' +
      '.messages{display:flex;flex:1;flex-direction:column;gap:10px;overflow:auto;padding:14px;background:#f5f8fa;list-style:none;margin:0}' +
      '.message{max-width:88%;white-space:pre-wrap;overflow-wrap:anywhere;border-radius:12px;padding:9px 11px;font-size:14px;line-height:1.45}' +
      '.visitor{align-self:flex-end;background:#075e68;color:#fff;border-bottom-right-radius:4px}' +
      '.agent{align-self:flex-start;background:#fff;border:1px solid #dce5e9;border-bottom-left-radius:4px}' +
      '.notice{margin:0;padding:8px 12px;font-size:12px;color:#526477;background:#fff}' +
      '.form{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:10px;border-top:1px solid #e4eaee;background:#fff}' +
      '.form input,.form textarea{min-width:0;border:1px solid #cad6dd;border-radius:8px;padding:9px;font:13px Arial,sans-serif;color:#10243a}' +
      '.form textarea{grid-column:1/-1;min-height:64px;resize:vertical}' +
      '.form input:focus,.form textarea:focus{outline:2px solid #147c86;outline-offset:1px}' +
      '.send{grid-column:1/-1;min-height:40px;border:0;border-radius:8px;background:#075e68;color:#fff;font:600 14px Arial,sans-serif;cursor:pointer}' +
      '.send:disabled{opacity:.55;cursor:wait}' +
      '.status{grid-column:1/-1;min-height:16px;margin:0;font-size:12px;color:#526477}' +
      '@media(max-width:480px){.launcher{right:16px;bottom:16px}.panel{right:8px;bottom:72px;width:calc(100vw - 16px);height:min(520px,calc(100vh - 88px))}}' +
      "</style>" +
      '<button class="launcher" type="button" aria-expanded="false">Chat with us</button>' +
      '<section class="panel" aria-label="Website chat" hidden>' +
      '<header class="header"><p class="title">Chat with Quozira</p><p class="intro">Send us a message and our team will reply here.</p></header>' +
      '<ol class="messages" aria-live="polite"></ol>' +
      '<p class="notice">Name and email are optional, but help us follow up.</p>' +
      '<form class="form">' +
      '<input name="name" maxlength="200" autocomplete="name" placeholder="Your name (optional)" aria-label="Your name (optional)">' +
      '<input name="email" type="email" maxlength="320" autocomplete="email" placeholder="Email (optional)" aria-label="Email (optional)">' +
      '<textarea name="content" maxlength="4000" required placeholder="Write your message..." aria-label="Write your message"></textarea>' +
      '<p class="status" role="status"></p>' +
      '<button class="send" type="submit">Send message</button>' +
      "</form></section>";
    document.body.appendChild(host);

    var launcher = shadow.querySelector(".launcher");
    var panel = shadow.querySelector(".panel");
    var form = shadow.querySelector(".form");
    var messages = shadow.querySelector(".messages");
    var status = shadow.querySelector(".status");
    var sendButton = shadow.querySelector(".send");
    var tokenKey = "quozira-connect:" + widgetId;
    var sessionToken = null;
    var sessionPromise = null;
    var polling = null;

    function readToken() {
      try {
        return window.localStorage.getItem(tokenKey);
      } catch {
        return null;
      }
    }

    function saveToken(value) {
      sessionToken = value;
      try {
        window.localStorage.setItem(tokenKey, value);
      } catch {
        // Keep the session in memory when browser storage is unavailable.
      }
    }

    function authHeaders() {
      var headers = { "Content-Type": "application/json" };
      if (sessionToken) headers.Authorization = "Bearer " + sessionToken;
      return headers;
    }

    async function createSession(retryWithoutToken) {
      if (sessionToken === null) sessionToken = readToken();
      var response = await fetch(
        apiBase + "/api/connect/widgets/" + widgetId + "/session",
        {
          method: "POST",
          headers: authHeaders(),
          body: "{}",
          mode: "cors",
        }
      );
      if (response.status === 401 && sessionToken && retryWithoutToken) {
        sessionToken = null;
        try {
          window.localStorage.removeItem(tokenKey);
        } catch {
          // Ignore unavailable browser storage.
        }
        return createSession(false);
      }
      if (!response.ok) throw new Error("session");
      var data = await response.json();
      saveToken(data.token);
    }

    async function ensureSession() {
      if (!sessionPromise) {
        sessionPromise = createSession(true).catch(function (error) {
          sessionPromise = null;
          throw error;
        });
      }
      return sessionPromise;
    }

    function renderMessages(items) {
      messages.replaceChildren();
      items.forEach(function (item) {
        if (item.sender_type !== "visitor" && item.sender_type !== "agent" && item.sender_type !== "assistant") {
          return;
        }
        var element = document.createElement("li");
        element.className =
          "message " + (item.sender_type === "visitor" ? "visitor" : "agent");
        element.textContent = item.content;
        messages.appendChild(element);
      });
      messages.scrollTop = messages.scrollHeight;
    }

    async function refreshMessages() {
      await ensureSession();
      var response = await fetch(
        apiBase + "/api/connect/widgets/" + widgetId + "/messages",
        { headers: authHeaders(), mode: "cors" }
      );
      if (response.status === 401) {
        sessionPromise = null;
        sessionToken = null;
        try {
          window.localStorage.removeItem(tokenKey);
        } catch {
          // Ignore unavailable browser storage.
        }
        await ensureSession();
        return refreshMessages();
      }
      if (!response.ok) throw new Error("messages");
      var data = await response.json();
      renderMessages(data.messages);
    }

    function showChat() {
      panel.hidden = false;
      launcher.setAttribute("aria-expanded", "true");
      status.textContent = "Connecting...";
      refreshMessages()
        .then(function () {
          status.textContent = "";
        })
        .catch(function () {
          status.textContent = "Chat is temporarily unavailable. Please try again.";
        });
      if (!polling) {
        polling = window.setInterval(function () {
          if (!panel.hidden) {
            refreshMessages().catch(function () {
              status.textContent = "Unable to refresh messages. Check your connection.";
            });
          }
        }, 5000);
      }
    }

    launcher.addEventListener("click", function () {
      if (panel.hidden) showChat();
      else {
        panel.hidden = true;
        launcher.setAttribute("aria-expanded", "false");
      }
    });

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var formData = new FormData(form);
      var content = String(formData.get("content") || "").trim();
      if (!content) return;

      sendButton.disabled = true;
      status.textContent = "Sending...";
      ensureSession()
        .then(function () {
          return fetch(
            apiBase + "/api/connect/widgets/" + widgetId + "/messages",
            {
              method: "POST",
              headers: authHeaders(),
              body: JSON.stringify({
                content: content,
                name: String(formData.get("name") || "").trim(),
                email: String(formData.get("email") || "").trim(),
              }),
              mode: "cors",
            }
          );
        })
        .then(function (response) {
          if (!response.ok) throw new Error("send");
          form.elements.content.value = "";
          status.textContent = "Message sent.";
          return refreshMessages();
        })
        .catch(function () {
          status.textContent = "Your message could not be sent. Please try again.";
        })
        .finally(function () {
          sendButton.disabled = false;
        });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
