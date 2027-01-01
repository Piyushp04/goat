package com.nutrinova.label;
import android.content.*;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.database.Cursor;
import java.io.*;

public class Photo extends ContentProvider {
  static final Uri URI=Uri.parse("content://com.nutrinova.label.demo.photo/label.jpg");
  public boolean onCreate(){return true;}
  public String getType(Uri u){return "image/jpeg";}
  public ParcelFileDescriptor openFile(Uri u,String mode)throws FileNotFoundException {
    if(!URI.equals(u)) throw new FileNotFoundException();
    return ParcelFileDescriptor.open(new File(getContext().getCacheDir(),"label.jpg"),ParcelFileDescriptor.parseMode(mode));
  }
  public Cursor query(Uri u,String[] p,String s,String[] a,String o){return null;}
  public Uri insert(Uri u,ContentValues v){return null;}
  public int update(Uri u,ContentValues v,String s,String[] a){return 0;}
  public int delete(Uri u,String s,String[] a){return 0;}
}
