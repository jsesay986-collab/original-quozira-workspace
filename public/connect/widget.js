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
      '.typing{align-self:flex-start;display:flex;align-items:center;gap:4px;border:1px solid #dce5e9;border-radius:12px;border-bottom-left-radius:4px;background:#fff;padding:11px 13px}' +
      '.typing-label{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}' +
      '.typing-dot{width:6px;height:6px;border-radius:50%;background:#687b88;animation:quozira-typing 1.1s infinite ease-in-out}' +
      '.typing-dot:nth-child(3){animation-delay:.15s}.typing-dot:nth-child(4){animation-delay:.3s}' +
      '@keyframes quozira-typing{0%,60%,100%{opacity:.35;transform:translateY(0)}30%{opacity:1;transform:translateY(-3px)}}' +
      '.notice{margin:0;padding:8px 12px;font-size:12px;color:#526477;background:#fff}' +
      '.actions{display:flex;padding:0 10px 8px;background:#fff}' +
      '.human{min-height:36px;border:1px solid #075e68;border-radius:8px;background:#fff;color:#075e68;font:600 13px Arial,sans-serif;cursor:pointer}' +
      '.handoff{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:10px;border-top:1px solid #e4eaee;background:#fff}' +
      '.handoff[hidden]{display:none}' +
      '.handoff input{min-width:0;border:1px solid #cad6dd;border-radius:8px;padding:9px;font:13px Arial,sans-serif}' +
      '.handoff button{grid-column:1/-1;min-height:36px;border:0;border-radius:8px;background:#075e68;color:#fff;font:600 13px Arial,sans-serif;cursor:pointer}' +
      '.form{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:10px;border-top:1px solid #e4eaee;background:#fff}' +
      '.form textarea{grid-column:1/-1;min-height:64px;resize:vertical;border:1px solid #cad6dd;border-radius:8px;padding:9px;font:13px Arial,sans-serif;color:#10243a}' +
      '.form textarea:focus{outline:2px solid #147c86;outline-offset:1px}' +
      '.send{grid-column:1/-1;min-height:40px;border:0;border-radius:8px;background:#075e68;color:#fff;font:600 14px Arial,sans-serif;cursor:pointer}' +
      '.send:disabled{opacity:.55;cursor:wait}' +
      '.status{grid-column:1/-1;min-height:16px;margin:0;font-size:12px;color:#526477}' +
      '@media(max-width:480px){.launcher{right:16px;bottom:16px}.panel{right:8px;bottom:72px;width:calc(100vw - 16px);height:min(520px,calc(100vh - 88px))}}' +
      "</style>" +
      '<button class="launcher" type="button" aria-expanded="false">Chat with us</button>' +
      '<section class="panel" aria-label="Website chat" hidden>' +
      '<header class="header"><p class="title">Chat with Quozira</p><p class="intro">Send us a message and our team will reply here.</p></header>' +
      '<ol class="messages" aria-live="polite"></ol>' +
      '<div class="actions"><button class="human" type="button">Request a human agent</button></div>' +
      '<form class="handoff" hidden>' +
      '<input name="handoff_name" maxlength="200" autocomplete="name" placeholder="Your name" required aria-label="Your name">' +
      '<input name="handoff_email" type="email" maxlength="320" autocomplete="email" placeholder="Email" required aria-label="Email">' +
      '<button type="submit">Request human support</button>' +
      '</form>' +
      '<form class="form">' +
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
    var humanButton = shadow.querySelector(".human");
    var handoff = shadow.querySelector(".handoff");
    var tokenKey = "quozira-connect:" + widgetId;
    var sessionToken = null;
    var sessionPromise = null;
    var polling = null;
    var shouldStickToBottom = true;
    var lastRenderedFingerprint = "";
    var waitingStartedAt = null;
    var waitingFallbackShown = false;

    messages.addEventListener("scroll", function () {
      var distanceFromBottom =
        messages.scrollHeight - messages.clientHeight - messages.scrollTop;
      shouldStickToBottom = distanceFromBottom < 64;
    });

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

    function renderMessages(items, agentTyping) {
      var fingerprint =
        items.map(function (item) { return item.id + ":" + item.sender_type + ":" + item.content.length; }).join("|") +
        ":" + (agentTyping ? "typing" : "");
      if (fingerprint === lastRenderedFingerprint) return;
      var previousScrollTop = messages.scrollTop;
      var previousDistanceFromBottom =
        messages.scrollHeight - messages.clientHeight - previousScrollTop;
      messages.replaceChildren();
      items.forEach(function (item) {
        if (item.sender_type !== "visitor" && item.sender_type !== "agent" && item.sender_type !== "assistant") {
          return;
        }
        var element = document.createElement("li");
        element.className =
          "message " + (item.sender_type === "visitor" ? "visitor" : "agent");
        element.textContent = item.content;
        if (item.sender_type === "assistant") {
          element.textContent = "QUOZIRA AI: " + item.content;
        }
        messages.appendChild(element);
      });
      if (agentTyping) {
        var typing = document.createElement("li");
        typing.className = "typing";
        typing.setAttribute("role", "status");
        typing.setAttribute("aria-label", "An agent is typing");
        typing.innerHTML =
          '<span class="typing-label">An agent is typing</span>' +
          '<span class="typing-dot"></span>' +
          '<span class="typing-dot"></span>' +
          '<span class="typing-dot"></span>';
        messages.appendChild(typing);
      }
      if (shouldStickToBottom || previousDistanceFromBottom < 64) {
        messages.scrollTop = messages.scrollHeight;
      } else {
        messages.scrollTop = previousScrollTop;
      }
      lastRenderedFingerprint = fingerprint;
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
      if (data.aiState === "WAITING_FOR_AGENT" || data.aiState === "HANDOVER_REQUESTED") {
        if (!waitingStartedAt) waitingStartedAt = Date.now();
        if (!waitingFallbackShown) {
          status.textContent = "Please hold on while I connect you to a live agent.";
        }
      } else if (data.aiState === "HUMAN_ACTIVE") {
        waitingStartedAt = null;
        waitingFallbackShown = false;
        status.textContent = "A human agent has taken over.";
      } else if (waitingStartedAt && !waitingFallbackShown) {
        waitingStartedAt = null;
      }
      renderMessages(data.messages, data.agentTyping === true);
    }

    function showChat() {
      panel.hidden = false;
      launcher.setAttribute("aria-expanded", "true");
      status.textContent = "Connecting...";
      refreshMessages()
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
        }, 3000);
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
      var handoffData = new FormData(handoff);
      var leaveMessage = handoff.querySelector("button").textContent === "Leave message";
      var handoffContent = leaveMessage
        ? "Customer left an offline message and requests a follow-up."
        : "I want to speak with a human agent.";
      ensureSession()
        .then(function () {
          return fetch(
            apiBase + "/api/connect/widgets/" + widgetId + "/messages",
            {
              method: "POST",
              headers: authHeaders(),
              body: JSON.stringify({
                content: handoffContent,
                name: String(handoffData.get("handoff_name") || "").trim(),
                email: String(handoffData.get("handoff_email") || "").trim(),
              }),
              mode: "cors",
            }
          );
        })
        .then(function (response) {
          if (!response.ok) throw new Error("handover");
          return response.json();
        })
        .then(function (data) {
          if (leaveMessage) {
            handoff.hidden = true;
            status.textContent = "Thank you. Your message has been left for the support team.";
            return refreshMessages();
          }
          if (data.handoverRequested) {
            handoff.hidden = true;
            waitingStartedAt = Date.now();
            waitingFallbackShown = false;
            status.textContent = "Please hold on while I connect you to a live agent.";
            window.setInterval(function () {
              if (!waitingStartedAt || waitingFallbackShown) return;
              var elapsed = Date.now() - waitingStartedAt;
              if (elapsed >= 120000) {
                waitingFallbackShown = true;
                status.textContent = "Unfortunately, no live agent is available at the moment. Is there anything else I can help you with, or would you like to leave a message below? We will reply within 20 hours. Thank you.";
                handoff.hidden = false;
                var handoffButton = handoff.querySelector("button");
                handoffButton.textContent = "Leave message";
                return;
              }
              if (elapsed >= 30000) {
                status.textContent = "Please hold on while I connect you to a live agent. You are still in the queue.";
              }
            }, 30000);
          } else {
            status.textContent = "The human handover could not be confirmed. Please try again.";
          }
          return refreshMessages();
        })
        .catch(function () {
          status.textContent = "The human handover could not be confirmed. Please try again.";
        });
    });

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var formData = new FormData(form);
      var content = String(formData.get("content") || "").trim();
      if (!content) return;
      var humanRequest = /(speak (with|to) (an? )?(agent|person)|talk to (a )?(real )?person|human agent|customer support|quelqu'un|parler (à|a) un agent|personne réelle)/i.test(content);
      if (humanRequest) {
        handoff.hidden = false;
        handoff.elements.handoff_name.focus();
        status.textContent = "Please add your name and email to request human support.";
        return;
      }

      sendButton.disabled = true;
      status.textContent = "Sending...";
      var visitorElement = document.createElement("li");
      visitorElement.className = "message visitor";
      visitorElement.textContent = content;
      messages.appendChild(visitorElement);
      messages.scrollTop = messages.scrollHeight;
      var aiTyping = document.createElement("li");
      aiTyping.className = "typing";
      aiTyping.setAttribute("role", "status");
      aiTyping.innerHTML = '<span class="typing-label">QUOZIRA AI is replying</span><span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span>';
      messages.appendChild(aiTyping);
      messages.scrollTop = messages.scrollHeight;
      ensureSession()
        .then(function () {
          return fetch(
            apiBase + "/api/connect/widgets/" + widgetId + "/messages",
            {
              method: "POST",
              headers: authHeaders(),
              body: JSON.stringify({
                content: content,
              }),
              mode: "cors",
            }
          );
        })
        .then(function (response) {
          if (!response.ok) throw new Error("send");
          return response.json();
        })
        .then(function (data) {
          aiTyping.remove();
          form.elements.content.value = "";
          if (data.assistantText) {
            var aiElement = document.createElement("li");
            aiElement.className = "message agent";
            aiElement.textContent = "QUOZIRA AI: " + data.assistantText;
            messages.appendChild(aiElement);
            messages.scrollTop = messages.scrollHeight;
            status.textContent = "";
          } else {
            status.textContent = "The AI response could not be displayed.";
          }
        })
        .catch(function () {
          aiTyping.remove();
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
