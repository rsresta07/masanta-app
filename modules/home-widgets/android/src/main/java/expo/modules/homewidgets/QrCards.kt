package expo.modules.homewidgets

import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import android.widget.RemoteViewsService

/** Hands the home screen one card per QR code. */
class QrCards : RemoteViewsService() {
  override fun onGetViewFactory(intent: Intent): RemoteViewsFactory = Cards(applicationContext)

  private class Cards(private val context: Context) : RemoteViewsFactory {
    private var codes = emptyList<WidgetStore.Code>()

    override fun onCreate() = Unit

    override fun onDataSetChanged() {
      codes = WidgetStore(context).codes()
    }

    override fun onDestroy() = Unit

    override fun getCount() = codes.size

    override fun getViewAt(position: Int): RemoteViews {
      val views = RemoteViews(context.packageName, R.layout.masanta_qr_card)
      val code = codes.getOrNull(position) ?: return views // the list may have become shorter meanwhile
      views.setImageViewBitmap(R.id.code, QrPictures.draw(code.dots, 480))
      views.setContentDescription(R.id.code, "QR ${code.name}")
      views.setTextViewText(R.id.name, code.name)
      views.setOnClickFillInIntent(R.id.card, Intent().putExtra(QrActivity.NAME, code.name))
      return views
    }

    override fun getLoadingView(): RemoteViews? = null

    override fun getViewTypeCount() = 1

    override fun getItemId(position: Int) = position.toLong()

    override fun hasStableIds() = false
  }
}
