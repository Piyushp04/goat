package com.nutrinova.label;
import android.app.Activity;
import android.content.*;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import android.webkit.*;
import android.view.WindowInsets;
import java.io.*;
public class Main extends Activity {
  ValueCallback<Uri[]> pending;
  WebView web;
  volatile Uri selected;
  public void onCreate(Bundle state){
    super.onCreate(state);
    web=new WebView(this);
    setContentView(web);
    web.addJavascriptInterface(new ReaderSettings(this), "ReaderSettings");
    web.addJavascriptInterface(new LabelReader(web), "NativeReader");
    ((android.view.View)web.getParent()).setOnApplyWindowInsetsListener((view,insets)->{
      view.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());
      return insets;
    });
    web.getSettings().setJavaScriptEnabled(true);
    web.getSettings().setDomStorageEnabled(true);
    web.getSettings().setCacheMode(WebSettings.LOAD_NO_CACHE);
    web.getSettings().setAllowFileAccess(false);
    web.setWebViewClient(new WebViewClient(){
      public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest req){return true;}
      public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest req){
        Uri u=req.getUrl();
        if(!"appassets.androidplatform.net".equals(u.getHost()))return null;
        String path=u.getLastPathSegment();
        if("selected-photo".equals(path) && selected!=null){
          try{
            Uri photo=selected;
            return new WebResourceResponse(getContentResolver().getType(photo),null,getContentResolver().openInputStream(photo));
          }catch(IOException | SecurityException e){return null;}
        }
        String type=path.endsWith(".jpeg")?"image/jpeg":path.endsWith(".js")?"application/javascript":path.endsWith(".html")?"text/html":"application/octet-stream";
        try{return new WebResourceResponse(type,null,getAssets().open(path));}
        catch(IOException e){return null;}
      }
    });
    web.setWebChromeClient(new WebChromeClient(){
      public boolean onShowFileChooser(WebView w,ValueCallback<Uri[]> cb,FileChooserParams params){
        pending=cb;
        boolean camera=params.isCaptureEnabled();
        Intent intent=camera?new Intent(MediaStore.ACTION_IMAGE_CAPTURE):new Intent(Intent.ACTION_GET_CONTENT).setType("image/*");
        if(camera)intent.putExtra(MediaStore.EXTRA_OUTPUT,Photo.URI).addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION|Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try{startActivityForResult(intent,camera?1:2);}
        catch(ActivityNotFoundException e){pending=null;cb.onReceiveValue(null);}
        return true;
      }
    });
    web.loadUrl("https://appassets.androidplatform.net/index.html");
  }
  protected void onActivityResult(int code,int result,Intent data){
    super.onActivityResult(code,result,data);
    if(pending==null)return;
    Uri uri=code==1?Photo.URI:data==null?null:data.getData();
    pending.onReceiveValue(null);
    if(result==RESULT_OK && uri!=null && "content".equals(uri.getScheme())){
      selected=uri;
      web.evaluateJavascript("scanSelectedPhoto()",null);
    }
    pending=null;
  }
}







