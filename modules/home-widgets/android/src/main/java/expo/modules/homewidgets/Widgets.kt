package expo.modules.homewidgets

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** One kind of widget. `draw` runs for each copy of it on the home screen. */
abstract class MasantaWidget : AppWidgetProvider() {
  internal abstract fun draw(context: Context, store: WidgetStore, id: Int): RemoteViews

  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    val store = WidgetStore(context)
    for (id in ids) manager.updateAppWidget(id, draw(context, store, id))
  }

  /** Resized: another height may have room for more. */
  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) =
    manager.updateAppWidget(id, draw(context, WidgetStore(context), id))

  /** Opens a page of the app. The app lock still asks first. */
  protected fun page(context: Context, path: String): PendingIntent {
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("masanta://$path"))
      .setPackage(context.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  companion object {
    val ALL = mapOf("add" to AddWidget::class.java, "month" to MonthWidget::class.java, "goal" to GoalWidget::class.java, "qr" to QrWidget::class.java)

    /** Draws every widget again, after the app handed over something new. */
    fun refresh(context: Context) {
      val manager = AppWidgetManager.getInstance(context) ?: return // a phone without widgets
      for (kind in ALL.values) {
        val ids = manager.getAppWidgetIds(ComponentName(context, kind))
        if (ids.isNotEmpty()) kind.getDeclaredConstructor().newInstance().onUpdate(context, manager, ids)
      }
    }
  }
}

class AddWidget : MasantaWidget() {
  override fun draw(context: Context, store: WidgetStore, id: Int) = RemoteViews(context.packageName, R.layout.masanta_add).apply {
    setOnClickPendingIntent(R.id.spending, page(context, "entry?type=expense"))
    setOnClickPendingIntent(R.id.income, page(context, "entry?type=income"))
    setOnClickPendingIntent(R.id.goal, page(context, "entry?type=saving"))
  }
}

private const val NOTE_FITS = 140 // dp

/** A title, a large figure, a line under it, a bar and a note. Without a figure, one sentence. */
private fun figure(context: Context, id: Int, data: JSONObject?, title: Int, otherwise: Int, open: PendingIntent) = RemoteViews(context.packageName, R.layout.masanta_figure).apply {
  setOnClickPendingIntent(android.R.id.background, open)
  val percent = data?.optInt("percent", -1) ?: -1
  val note = data?.optString("note").orEmpty()
  setTextViewText(R.id.title, data?.optString("title") ?: context.getString(title))
  setTextViewText(R.id.hero, data?.optString("hero").orEmpty())
  setTextViewText(R.id.label, data?.optString("label") ?: context.getString(otherwise))
  setTextViewText(R.id.note, note)
  setProgressBar(R.id.bar, 100, maxOf(0, percent), false)
  show(R.id.hero, data != null)
  show(R.id.bar, percent >= 0)
  val height = AppWidgetManager.getInstance(context)?.getAppWidgetOptions(id)?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT) ?: 0
  show(R.id.note, note.isNotEmpty() && (height == 0 || height >= NOTE_FITS))
}

private fun RemoteViews.show(id: Int, on: Boolean) = setViewVisibility(id, if (on) View.VISIBLE else View.GONE)

class MonthWidget : MasantaWidget() {
  override fun draw(context: Context, store: WidgetStore, id: Int): RemoteViews {
    val month = store.month()
    // The figures of a month that is over would look like this month's.
    val today = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
    val over = month != null && month.optString("until") < today
    return figure(context, id, if (over) null else month, R.string.masanta_widget_month, if (over) R.string.masanta_new_month else R.string.masanta_open, page(context, ""))
  }
}

class GoalWidget : MasantaWidget() {
  override fun draw(context: Context, store: WidgetStore, id: Int) =
    figure(context, id, store.goal(), R.string.masanta_widget_goal, if (store.known) R.string.masanta_no_goal else R.string.masanta_open, page(context, "goals"))
}

/** The QR codes as a stack of cards. A swipe up or down, or an arrow, shows the next one. */
class QrWidget : MasantaWidget() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    super.onUpdate(context, manager, ids)
    manager.notifyAppWidgetViewDataChanged(ids, R.id.cards)
  }

  override fun draw(context: Context, store: WidgetStore, id: Int) = RemoteViews(context.packageName, R.layout.masanta_qrs).apply {
    // Android tells the lists of two widgets apart by the address alone.
    setRemoteAdapter(R.id.cards, Intent(context, QrCards::class.java).setData(Uri.parse("masanta-widget://qr/$id")))
    setEmptyView(R.id.cards, R.id.empty)
    setOnClickPendingIntent(R.id.empty, page(context, "accounts"))
    // Each card adds its own name to this one, so it has to be changeable. It names our own screen, so nothing else can get it.
    val large = Intent(context, QrActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
    val changeable = if (android.os.Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
    setPendingIntentTemplate(R.id.cards, PendingIntent.getActivity(context, 0, large, PendingIntent.FLAG_UPDATE_CURRENT or changeable))
    show(R.id.arrows, store.codes().size > 1)
    setOnClickPendingIntent(R.id.previous, turn(context, PREVIOUS, id))
    setOnClickPendingIntent(R.id.next, turn(context, NEXT, id))
  }

  private fun turn(context: Context, action: String, id: Int): PendingIntent {
    val intent = Intent(context, QrWidget::class.java).setAction(action).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
    return PendingIntent.getBroadcast(context, id, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  override fun onReceive(context: Context, intent: Intent) {
    val id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
    if (intent.action != NEXT && intent.action != PREVIOUS) return super.onReceive(context, intent)
    if (id == AppWidgetManager.INVALID_APPWIDGET_ID) return
    val views = RemoteViews(context.packageName, R.layout.masanta_qrs)
    if (intent.action == NEXT) views.showNext(R.id.cards) else views.showPrevious(R.id.cards)
    AppWidgetManager.getInstance(context)?.partiallyUpdateAppWidget(id, views)
  }

  private companion object {
    const val NEXT = "expo.modules.homewidgets.NEXT"
    const val PREVIOUS = "expo.modules.homewidgets.PREVIOUS"
  }
}
