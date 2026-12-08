// Unity -> Assets/Plugins/WebGL/LogioxBridge.jslib
// Liga o C# do jogo à página Vue (window.logioxSaveSession).
mergeInto(LibraryManager.library, {
  LogioxSaveSession: function (jsonPtr) {
    var json = UTF8ToString(jsonPtr);
    if (typeof window.logioxSaveSession === 'function') {
      window.logioxSaveSession(json);
    }
  }
});
