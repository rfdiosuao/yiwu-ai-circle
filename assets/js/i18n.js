/* Yiwu AI Circle: lightweight Chinese/English localization for the public site. */
(function () {
  "use strict";

  var translations = null;
  var prefixKeys = [];
  var dictLoading = false;
  var STORAGE_KEY = "ywai.language";
  var language = localStorage.getItem(STORAGE_KEY) === "en" ? "en" : "zh-CN";
  var textStates = new WeakMap();
  var attrStates = new WeakMap();
  var observer;
  var applying = false;
  var lastApplied = null;
  var ATTRS = ["placeholder", "aria-label", "title", "alt", "content"];
  function setDict(dict) {
    translations = dict;
    prefixKeys = Object.keys(translations).filter(function (key) { return /\s$/.test(key) || /\s$/.test(translations[key]); })
      .sort(function (a, b) { return b.length - a.length; });
  }

  function loadDict(done) {
    if (translations || window.YW_EN_DICT) { if (!translations) setDict(window.YW_EN_DICT); done(); return; }
    if (dictLoading) { setTimeout(function () { loadDict(done); }, 30); return; }
    dictLoading = true;
    var tag = document.querySelector('script[src*="i18n.js"]');
    var url = tag ? tag.getAttribute("src").replace(/i18n\.js(\?.*)?$/, "i18n-en.js?v=12143") : "assets/js/i18n-en.js?v=12143";
    var s = document.createElement("script");
    s.src = url;
    s.onload = function () { dictLoading = false; if (window.YW_EN_DICT) setDict(window.YW_EN_DICT); done(); };
    s.onerror = function () { dictLoading = false; done(); };
    document.head.appendChild(s);
  }

  function translated(source) {
    if (language !== "en" || !translations) return source;
    if (Object.prototype.hasOwnProperty.call(translations, source)) return translations[source].replace(/\s+$/, "");
    for (var i = 0; i < prefixKeys.length; i++) {
      var key = prefixKeys[i];
      if (source.indexOf(key) === 0) return translations[key] + source.slice(key.length);
    }
    return source;
  }

  function translateText(node) {
    if (!node || !node.parentElement || node.parentElement.closest("[data-language-toggle],[data-community-text]") || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(node.parentElement.tagName)) return;
    var state = textStates.get(node);
    if (!state) state = { source: node.nodeValue, rendered: null };
    else if (node.nodeValue !== state.rendered) state.source = node.nodeValue;
    var source = state.source;
    var key = source.trim();
    var output = key ? translated(key) : source;
    if (language === "en" && node.parentElement.closest(".tabbar")) {
      if(key==="社区") output="Feed";
      if(key==="商家") output="Shops";
    }
    if (output !== key) output = source.replace(key, output);
    state.rendered = output;
    textStates.set(node, state);
    if (node.nodeValue !== output) node.nodeValue = output;
  }

  function translateAttribute(el, name) {
    var states = attrStates.get(el) || {};
    var state = states[name];
    var current = el.getAttribute(name);
    if (current === null) return;
    if (!state) state = { source: current, rendered: null };
    else if (current !== state.rendered) state.source = current;
    var output = translated(state.source);
    state.rendered = output;
    states[name] = state;
    attrStates.set(el, states);
    if (current !== output) el.setAttribute(name, output);
  }

  function processElement(el) {
    if (el.nodeType === Node.TEXT_NODE) { translateText(el); return; }
    if (el.nodeType !== Node.ELEMENT_NODE || el.hasAttribute("data-language-toggle")) return;
    ATTRS.forEach(function (name) { if (el.hasAttribute(name)) translateAttribute(el, name); });
    Array.prototype.forEach.call(el.childNodes, processElement);
  }

  function addToggle() {
    if (document.querySelector("[data-language-toggle]")) return;
    var button = document.createElement("button");
    button.type = "button";
    button.className = "language-toggle";
    button.setAttribute("data-language-toggle", "");
    button.addEventListener("click", function () {
      language = language === "en" ? "zh-CN" : "en";
      localStorage.setItem(STORAGE_KEY, language);
      apply();
    });
    var headActions = document.querySelector(".masthead .head-actions");
    var authTop = document.querySelector(".auth__panel-top");
    var event = document.querySelector("[data-ev]");
    if (headActions) headActions.insertBefore(button, headActions.firstChild);
    else if (authTop) authTop.appendChild(button);
    else if (event) { button.classList.add("language-toggle--floating"); document.body.appendChild(button); }
    else return;
    button.setAttribute("aria-label", language === "en" ? "Switch to Chinese" : "切换到英文");
    button.textContent = language === "en" ? "中文" : "EN";
  }

  function apply() {
    if (applying) return;
    applying = true;
    document.documentElement.lang = language;
    addToggle();
    if (language === "en" && !translations) {
      applying = false;
      loadDict(function () { apply(); });
      return;
    }
    if (language === "en" || lastApplied === "en") processElement(document.documentElement);
    lastApplied = language;
    var button = document.querySelector("[data-language-toggle]");
    if (button) {
      button.textContent = language === "en" ? "中文" : "EN";
      button.setAttribute("aria-label", language === "en" ? "Switch to Chinese" : "切换到英文");
      button.setAttribute("title", language === "en" ? "Switch to Chinese" : "切换到英文");
    }
    applying = false;
    document.dispatchEvent(new CustomEvent("ywai:languagechange", { detail: { language: language } }));
  }

  window.YW = window.YW || {};
  window.YW.i18n = {
    t: translated,
    language: function () { return language; },
    setLanguage: function (next) {
      language = next === "en" ? "en" : "zh-CN";
      localStorage.setItem(STORAGE_KEY, language);
      apply();
    },
    apply: apply
  };

  function init() {
    apply();
    observer = new MutationObserver(function (records) {
      if (applying) return;
      if (language !== "en" || !translations) return;
      records.forEach(function (record) {
        if (record.type === "characterData") translateText(record.target);
        else if (record.type === "attributes") translateAttribute(record.target, record.attributeName);
        else Array.prototype.forEach.call(record.addedNodes, processElement);
      });
    });
    observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
