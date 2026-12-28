package moh.adventures;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import java.util.ArrayList;

/** Only in the test build: shares several photos at once, as a gallery does. The command line of a phone cannot. */
public class Sharer extends Activity {
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    ArrayList<Uri> l = new ArrayList<>();
    for (String u : getIntent().getStringExtra("uris").split(",")) l.add(Uri.parse(u));
    startActivity(new Intent(Intent.ACTION_SEND_MULTIPLE).setClass(this, MainActivity.class).setType("image/jpeg").putParcelableArrayListExtra(Intent.EXTRA_STREAM, l).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    finish();
  }
}
