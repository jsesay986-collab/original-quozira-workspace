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
    if (!document.body || document.getElementById("quozira-connect-" + widgetId)) return;

    var host = document.createElement("div");
    host.id = "quozira-connect-" + widgetId;
    var shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML =
      "<style>" +
      ":host{all:initial;font-family:Arial,sans-serif;color:#10243a}" +
      "*{box-sizing:border-box}" +
      ".launcher{position:fixed;right:24px;bottom:24px;z-index:2147483000;border:0;border-radius:999px;background:#075e68;color:#fff;padding:14px 20px;font:600 15px Arial,sans-serif;box-shadow:0 8px 24px #10243a38;cursor:pointer}" +
      ".panel{position:fixed;right:24px;bottom:84px;z-index:2147483000;display:flex;flex-direction:column;width:min(360px,calc(100vw - 32px));height:min(520px,calc(100vh - 112px));overflow:hidden;border:1px solid #d5e0e6;border-radius:12px;background:#fff;box-shadow:0 12px 40px #10243a38}" +
      ".panel[hidden]{display:none}" +
      ".header{padding:16px 18px;background:#075e68;color:#fff}" +
      ".title{margin:0;font-size:16px;font-weight:700}" +
      ".intro{margin:5px 0 0;font-size:13px;line-height:1.4;color:#e3f3f2}" +
      ".messages{display:flex;flex:1;flex-direction:column;gap:10px;overflow:auto;padding:14px;background:#f5f8fa;list-style:none;margin:0}" +
      ".message{max-width:88%;white-space:pre-wrap;overflow-wrap:anywhere;border-radius:10px;padding:9px 11px;font-size:14px;line-height:1.45}" +
      ".visitor{align-self:flex-end;background:#075e68;color:#fff}" +
      ".agent{align-self:flex-start;background:#fff;border:1px solid #dce5e9}" +
      ".typing{align-self:flex-start;display:flex;gap:4px;border:1px solid #dce5e9;border-radius:10px;background:#fff;padding:11px 13px}" +
      ".typing-label{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)}" +
      ".typing-dot{width:6px;height:6px;border-radius:50%;background:#687b88}" +
      ".handoff{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:10px;border-top:1px solid #e4eaee;background:#fff}" +
      ".handoff[hidden]{display:none}" +
      ".handoff input{min-width:0;border:1px solid #cad6dd;border-radius:8px;padding:9px;font:13px Arial,sans-serif}" +
      ".handoff button{grid-column:1/-1;min-height:36px;border:0;border-radius:8px;background:#075e68;color:#fff;font:600 13px Arial,sans-serif}" +
      ".form{display:grid;grid-template-columns:1fr auto;gap:8px;padding:10px;border-top:1px solid #e4eaee;background:#fff}" +
      ".form textarea{min-height:64px;resize:vertical;border:1px solid #cad6dd;border-radius:8px;padding:9px;font:13px Arial,sans-serif;color:#10243a}" +
      ".send{align-self:end;min-height:40px;border:0;border-radius:8px;background:#075e68;color:#fff;font:600 14px Arial,sans-serif;padding:0 14px}" +
      ".status{grid-column:1/-1;min-height:16px;margin:0;font-size:12px;color:#526477}" +
      ".human-row{display:flex;padding:0 10px 8px}" +
      ".human{min-height:36px;border:1px solid #075e68;border-radius:8px;background:#fff;color:#075e68;font:600 13px Arial,sans-serif}" +
      "@media(max-width:480px){.launcher{right:16px;bottom:16px}.panel{right:8px;bottom:72px;width:calc(100vw - 16px);height:min(520px,calc(100vh - 88px))}}" +
      "</style>" +
      '<button class="launcher" type="button" aria-expanded="false">Chat with us</button>' +
      '<section class="panel" aria-label="Website chat" hidden>' +
      '<header class="header"><p class="title">Chat with Quozira</p><p class="intro">Send us a message and our team will reply here.</p></header>' +
      '<ol class="messages" aria-live="polite"></ol>' +
      '<div class="human-row"><button class="human" type="button">Request support</button></div>' +
      '<form class="handoff" hidden>' +
      '<input name="handoff_name" maxlength="200" autocomplete="name" placeholder="Your name" required>' +
      '<input name="handoff_email" type="email" maxlength="320" autocomplete="email" placeholder="Email" required>' +
      '<button type="submit">Request human support</button>' +
      '</form>' +
      '<form class="form">' +
      '<textarea name="content" maxlength="4000" required placeholder="Write your message..." aria-label="Write your message"></textarea>' +
      '<button class="send" type="submit">Send</button>' +
      '<p class="status" role="status"></p>' +
      '</form></section>';
    document.body.appendChild(host);

    var launcher = shadow.querySelector(".launcher");
    var panel = shadow.querySelector(".panel");
    var form = shadow.querySelector(".form");
    var handoff = shadow.querySelector(".handoff");
    var humanButton = shadow.querySelector(".human");
    var messages = shadow.querySelector(".messages");
    var status = shadow.querySelector(".status");
    var sendButton = shadow.querySelector(".send");
    var tokenKey = "quozira-connect:" + widgetId;
    var sessionToken = null;
    var sessionPromise = null;
    var polling = null;
    var lastSignature = "";
    var followLatest = true;

    messages.addEventListener("scroll", function () {
      followLatest = messages.scrollHeight - messages.scrollTop - messages.clientHeight < 64;
    });

    function readToken() {
      try { return window.localStorage.getItem(tokenKey); } catch { return null; }
    }
    function saveToken(value) {
      sessionToken = value;
      try { window.localStorage.setItem(tokenKey, value); } catch {}
    }
    function authHeaders() {
      var headers = { "Content-Type": "application/json" };
      if (sessionToken) headers.Authorization = "Bearer " + sessionToken;
      return headers;
    }

    async function createSession(retryWithoutToken) {
      if (sessionToken === null) sessionToken = readToken();
      var response = await fetch(apiBase + "/api/connect/widgets/" + widgetId + "/session", {
        method: "POST",
        headers: authHeaders(),
        body: "{}",
        mode: "cors",
      });
      if (response.status === 401 && sessionToken && retryWithoutToken) {
        sessionToken = null;
        try { window.localStorage.removeItem(tokenKey); } catch {}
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

    function renderMessages(items, agentTyping) {
      var signature = items.map(function (item) { return item.id + ":" + item.sender_type + ":" + item.content; }).join("|") + ":" + (agentTyping ? "typing" : "");
      if (signature === lastSignature) return;
      lastSignature = signature;
      var previousTop = messages.scrollTop;
      var previousHeight = messages.scrollHeight;
      messages.replaceChildren();
      items.forEach(function (item) {
        if (item.sender_type !== "visitor" && item.sender_type !== "agent" && item.sender_type !== "assistant") return;
        var element = document.createElement("li");
        element.className = "message " + (item.sender_type === "visitor" ? "visitor" : "agent");
        element.textContent = item.content;
        messages.appendChild(element);
      });
      if (agentTyping) {
        var typing = document.createElement("li");
        typing.className = "typing";
        typing.innerHTML = '<span class="typing-label">Support is typing</span><span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span>';
        messages.appendChild(typing);
      }
      if (followLatest) messages.scrollTop = messages.scrollHeight;
      else messages.scrollTop = previousTop + (messages.scrollHeight - previousHeight);
    }

    async function refreshMessages() {
      await ensureSession();
      var response = await fetch(apiBase + "/api/connect/widgets/" + widgetId + "/messages", { headers: authHeaders(), mode: "cors" });
      if (response.status === 401) {
        sessionPromise = null;
        sessionToken = null;
        try { window.localStorage.removeItem(tokenKey); } catch {}
        await ensureSession();
        return refreshMessages();
      }
      if (!response.ok) throw new Error("messages");
      var data = await response.json();
      renderMessages(data.messages, data.agentTyping === true);
    }

    function showChat() {
      panel.hidden = false;
      launcher.setAttribute("aria-expanded", "true");
      refreshMessages().catch(function () {
        status.textContent = "Chat is temporarily unavailable.";
      });
      if (!polling) {
        polling = window.setInterval(function () {
          if (!panel.hidden) refreshMessages().catch(function () {});
        }, 2000);
      }
    }

    launcher.addEventListener("click", function () {
      if (panel.hidden) showChat();
      else {
        panel.hidden = true;
        launcher.setAttribute("aria-expanded", "false");
      }
    });

    humanButton.addEventListener("click", function () {
      handoff.hidden = !handoff.hidden;
      if (!handoff.hidden) handoff.elements.handoff_name.focus();
    });

    handoff.addEventListener("submit", function (event) {
      event.preventDefault();
      var data = new FormData(handoff);
      ensureSession().then(function () {
        return fetch(apiBase + "/api/connect/widgets/" + widgetId + "/messages", {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({
            content: "I would like human support.",
            name: String(data.get("handoff_name") || "").trim(),
            email: String(data.get("handoff_email") || "").trim(),
          }),
          mode: "cors",
        });
      }).then(function (response) {
        if (!response.ok) throw new Error("send");
        handoff.hidden = true;
        status.textContent = "Your request has been sent to the support team.";
        return refreshMessages();
      }).catch(function () {
        status.textContent = "Your request could not be sent.";
      });
    });

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var content = String(new FormData(form).get("content") || "").trim();
      if (!content) return;
      sendButton.disabled = true;
      status.textContent = "Sending...";
      ensureSession().then(function () {
        return fetch(apiBase + "/api/connect/widgets/" + widgetId + "/messages", {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({ content: content }),
          mode: "cors",
        });
      }).then(function (response) {
        if (!response.ok) throw new Error("send");
        form.elements.content.value = "";
        status.textContent = "Message sent.";
        return refreshMessages();
      }).catch(function () {
        status.textContent = "Your message could not be sent.";
      }).finally(function () {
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
