// Unity -> Assets/Scripts/LogioxBridge.cs
using System;
using System.Runtime.InteropServices;
using UnityEngine;

public static class LogioxBridge
{
#if UNITY_WEBGL && !UNITY_EDITOR
    [DllImport("__Internal")]
    private static extern void LogioxSaveSession(string json);
#else
    private static void LogioxSaveSession(string json)
    {
        Debug.Log("[LogioxBridge] (editor) " + json);
    }
#endif

    [Serializable]
    private class SessionData
    {
        public string game_key;      // identificador estável do jogo, ex.: "memoria"
        public string started_at;    // ISO 8601 UTC
        public string ended_at;      // ISO 8601 UTC
        public int score;
        public int correct_count;
        public int error_count;
        public int level;
        public string metrics_json;  // opcional: JSON extra, ex.: {"tempo_reacao_ms":812}
    }

    /// <summary>Chamar no FIM de cada jogo/ronda.</summary>
    public static void SaveSession(string gameKey, DateTime startedUtc, int score,
                                   int correct, int errors, int level = 0,
                                   string metricsJson = "")
    {
        var data = new SessionData
        {
            game_key = gameKey,
            started_at = startedUtc.ToUniversalTime().ToString("o"),
            ended_at = DateTime.UtcNow.ToString("o"),
            score = score,
            correct_count = correct,
            error_count = errors,
            level = level,
            metrics_json = metricsJson ?? ""
        };
        LogioxSaveSession(JsonUtility.ToJson(data));
    }
}

// Exemplo de uso, no fim de uma ronda:
//   LogioxBridge.SaveSession("memoria", startTimeUtc, score, acertos, erros, nivel);
