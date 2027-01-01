package com.voicephonecontroller;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.widget.Button;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

import okhttp3.Call;
import okhttp3.Callback;
import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;

public class MainActivity extends AppCompatActivity {
    private static final int REQ_PERMS = 1001;

    private TextView statusText;
    private TextView resultText;
    private Button voiceButton;
    private Button settingsButton;
    private Button historyButton;

    private SpeechRecognizer speechRecognizer;
    private boolean isListening = false;

    private String serverUrl = "http://127.0.0.1:3000";

    private OkHttpClient http = new OkHttpClient();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        statusText = findViewById(R.id.statusText);
        resultText = findViewById(R.id.resultText);
        voiceButton = findViewById(R.id.voiceButton);
        settingsButton = findViewById(R.id.settingsButton);
        historyButton = findViewById(R.id.historyButton);

        requestPermissions();

        speechRecognizer = SpeechRecognizer.createSpeechRecognizer(this);
        speechRecognizer.setRecognitionListener(new RecognitionListener() {
            @Override
            public void onReadyForSpeech(Bundle params) { statusText.setText(R.string.listening); }

            @Override
            public void onBeginningOfSpeech() { }

            @Override
            public void onRmsChanged(float rmsdB) { }

            @Override
            public void onBufferReceived(byte[] buffer) { }

            @Override
            public void onEndOfSpeech() { statusText.setText(R.string.not_listening); isListening = false; }

            @Override
            public void onError(int error) {
                statusText.setText(R.string.not_listening);
                isListening = false;
                Toast.makeText(MainActivity.this, "Speech error: " + error, Toast.LENGTH_SHORT).show();
            }

            @Override
            public void onResults(Bundle results) {
                ArrayList<String> matches = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                if (matches != null && !matches.isEmpty()) {
                    String text = matches.get(0);
                    resultText.setText(text);
                    sendVoiceCommand(text);
                }
                statusText.setText(R.string.not_listening);
                isListening = false;
            }

            @Override
            public void onPartialResults(Bundle partialResults) { }

            @Override
            public void onEvent(int eventType, Bundle params) { }
        });

        voiceButton.setOnClickListener(v -> toggleListening());
        settingsButton.setOnClickListener(v -> openSettings());
        historyButton.setOnClickListener(v -> openHistory());
    }

    private void toggleListening() {
        if (isListening) {
            speechRecognizer.stopListening();
            isListening = false;
            statusText.setText(R.string.not_listening);
        } else {
            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-IN");
            intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            speechRecognizer.startListening(intent);
            isListening = true;
            statusText.setText(R.string.listening);
        }
    }

    private void sendVoiceCommand(String text) {
        try {
            JSONObject json = new JSONObject();
            json.put("text", text);
            RequestBody body = RequestBody.create(MediaType.parse("application/json"), json.toString());
            Request req = new Request.Builder()
                    .url(serverUrl + "/api/voice")
                    .post(body)
                    .build();
            http.newCall(req).enqueue(new Callback() {
                @Override
                public void onFailure(Call call, IOException e) {
                    runOnUiThread(() -> Toast.makeText(MainActivity.this, "Network error: " + e.getMessage(), Toast.LENGTH_SHORT).show());
                }

                @Override
                public void onResponse(Call call, Response response) throws IOException {
                    final String resp = response.body().string();
                    runOnUiThread(() -> resultText.append("\nResult: " + resp));
                }
            });
        } catch (JSONException e) {
            Toast.makeText(this, "JSON error", Toast.LENGTH_SHORT).show();
        }
    }

    private void requestPermissions() {
        String[] perms = {
                Manifest.permission.RECORD_AUDIO,
                Manifest.permission.CALL_PHONE,
                Manifest.permission.SEND_SMS,
                Manifest.permission.CAMERA,
                Manifest.permission.READ_EXTERNAL_STORAGE,
                Manifest.permission.WRITE_EXTERNAL_STORAGE,
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION,
                Manifest.permission.READ_CONTACTS,
                Manifest.permission.WRITE_CONTACTS,
        };
        List<String> need = new ArrayList<>();
        for (String p : perms) {
            if (ContextCompat.checkSelfPermission(this, p) != PackageManager.PERMISSION_GRANTED) need.add(p);
        }
        if (!need.isEmpty()) {
            ActivityCompat.requestPermissions(this, need.toArray(new String[0]), REQ_PERMS);
        }
    }

    private void openSettings() {
        // Open settings activity (placeholder)
        Toast.makeText(this, "Settings: configure server URL & keys", Toast.LENGTH_SHORT).show();
    }

    private void openHistory() {
        // Open history activity (placeholder)
        Toast.makeText(this, "History: view past commands", Toast.LENGTH_SHORT).show();
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        if (speechRecognizer != null) speechRecognizer.destroy();
    }
}
