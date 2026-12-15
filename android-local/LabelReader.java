package com.nutrinova.label;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Rect;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import org.json.JSONArray;

final class LabelReader {
    private final WebView web;
    private final TextRecognizer reader = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
    LabelReader(WebView web) {
        this.web = web;
        // Warm up the bundled recognizer while the user selects a picture.
        Bitmap blank = Bitmap.createBitmap(64, 64, Bitmap.Config.ARGB_8888);
        reader.process(InputImage.fromBitmap(blank, 0)).addOnCompleteListener(task -> blank.recycle());
    }

    @JavascriptInterface public void read(int id, String encoded) {
        try {
            byte[] bytes = Base64.decode(encoded, Base64.DEFAULT);
            Bitmap bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
            reader.process(InputImage.fromBitmap(bitmap, 0))
                .addOnSuccessListener(text -> finish(id, words(text)))
                .addOnFailureListener(error -> finish(id, new JSONArray()))
                .addOnCompleteListener(task -> bitmap.recycle());
        } catch (RuntimeException error) {
            finish(id, new JSONArray());
        }
    }

    private JSONArray words(Text text) {
        JSONArray output = new JSONArray();
        for (Text.TextBlock block : text.getTextBlocks()) {
            for (Text.Line line : block.getLines()) {
                for (Text.Element word : line.getElements()) {
                    Rect r = word.getBoundingBox();
                    if (r != null) output.put(new JSONArray().put(word.getText())
                        .put(r.left).put(r.top).put(r.right).put(r.bottom));
                }
            }
        }
        return output;
    }

    private void finish(int id, JSONArray result) {
        web.post(() -> web.evaluateJavascript("acceptWords("+id+","+result+")", null));
    }
}
