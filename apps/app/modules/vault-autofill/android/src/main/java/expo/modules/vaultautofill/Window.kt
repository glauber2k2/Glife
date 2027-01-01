package expo.modules.vaultautofill

import android.app.Activity
import android.content.Context
import android.content.res.ColorStateList
import android.content.res.Configuration
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.os.Build
import android.os.Bundle
import android.os.CancellationSignal
import android.text.Editable
import android.text.InputType
import android.text.TextUtils
import android.text.TextWatcher
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.WindowInsets
import android.view.WindowManager
import android.view.animation.PathInterpolator
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast

/** Janela do cofre sobre outro app: sem print, uma digital por vez, e o que foi aberto some quando ela sai da frente. */
abstract class VaultWindow : Activity() {
  private var vault: OpenVault? = null
  private val stop = CancellationSignal()

  override fun onCreate(state: Bundle?) {
    super.onCreate(null)
    window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) window.setDecorFitsSystemWindows(false)
    // O que se digita aqui não é oferecido a nenhum gerenciador de senhas.
    window.decorView.importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS
    // Refeita pelo sistema depois de fechar o processo: o que ela mostrava não existe mais.
    if (state != null) return finish()
    start()
  }

  protected abstract fun start()

  /** `refused`: cancelou ou o aparelho recusou. */
  protected fun unlock(title: String, subtitle: String, refused: (String?) -> Unit = { finish() }, then: (OpenVault) -> Unit) {
    vault?.let { return then(it) }
    Fill.unlock(this, title, subtitle, stop) { r ->
      if (isFinishing || isDestroyed) {
        (r as? Unlock.Ok)?.vault?.close()
        return@unlock
      }
      when (r) {
        is Unlock.Ok -> {
          vault = r.vault
          try {
            then(r.vault)
          } catch (_: Exception) {
            problem("Não deu para concluir", "Nada foi alterado. Abra o Glife e confira em Senhas.")
          }
        }
        is Unlock.Cancel -> refused(null)
        is Unlock.Failed -> refused(r.message)
        is Unlock.Changed -> problem("Ligue o preenchimento de novo", "Uma digital nova foi cadastrada, ou o preenchimento foi desligado. No Glife, abra Senhas, Segurança do cofre e Preenchimento.")
      }
    }
  }

  protected fun problem(title: String, text: String) = sheet {
    title(title)
    caption(text)
    pair("Fechar", { finish() }, "Abrir o Glife") {
      packageManager.getLaunchIntentForPackage(packageName)?.let(::startActivity)
      finish()
    }
  }

  protected fun say(text: String) = Toast.makeText(applicationContext, text, Toast.LENGTH_SHORT).show()
  protected fun sheet(build: Sheet.() -> Unit) = Sheet(this) { finish() }.show(build)

  override fun onStop() {
    super.onStop()
    if (!isChangingConfigurations) finish()
  }

  override fun onDestroy() {
    stop.cancel()
    vault?.close()
    vault = null
    super.onDestroy()
  }

  override fun finish() {
    super.finish()
    @Suppress("DEPRECATION") overridePendingTransition(0, 0)
  }
}

/** Folha de baixo no desenho Cobalto, em Views: aqui o React Native não está aberto. */
class Sheet(private val host: Activity, private val dismiss: () -> Unit) {
  private val dark = host.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
  private val body = LinearLayout(host).apply { orientation = LinearLayout.VERTICAL }
  private val moves get() = android.animation.ValueAnimator.areAnimatorsEnabled()

  private fun dp(n: Number) = (n.toFloat() * host.resources.displayMetrics.density).toInt()
  private fun color(id: Int) = host.getColor(id)
  private fun font(id: Int): Typeface = host.resources.getFont(id)
  private fun shape(fill: Int, radius: Int) = GradientDrawable().apply {
    setColor(fill)
    cornerRadius = dp(radius).toFloat()
  }

  fun show(build: Sheet.() -> Unit) {
    val again = host.findViewById<View>(R.id.vault_title) != null
    build()
    val scroll = object : ScrollView(host) {
      override fun onMeasure(w: Int, h: Int) = super.onMeasure(w, View.MeasureSpec.makeMeasureSpec(minOf(View.MeasureSpec.getSize(h), dp(620)), View.MeasureSpec.AT_MOST))
    }.apply {
      background = shape(color(R.color.vault_card), 28)
      clipToOutline = true
      isVerticalScrollBarEnabled = false
      isClickable = true
      body.setPadding(dp(20), dp(24), dp(20), dp(20))
      addView(body)
    }
    val root = FrameLayout(host).apply {
      id = R.id.vault_title
      setBackgroundColor(color(R.color.vault_scrim))
      contentDescription = "Fechar"
      // Nada vale se houver outra janela por cima.
      filterTouchesWhenObscured = true
      setOnClickListener { dismiss() }
      val wide = host.resources.configuration.screenWidthDp >= 600
      addView(scroll, FrameLayout.LayoutParams(if (wide) dp(440) else MATCH_PARENT, WRAP_CONTENT, if (wide) Gravity.CENTER else Gravity.BOTTOM).apply { setMargins(dp(10), dp(10), dp(10), dp(10)) })
      setOnApplyWindowInsetsListener { v, insets ->
        // A barra do sistema e o teclado nunca cobrem a folha.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.ime() or WindowInsets.Type.displayCutout()).let { v.setPadding(it.left, it.top, it.right, it.bottom) }
        else @Suppress("DEPRECATION") v.setPadding(insets.systemWindowInsetLeft, insets.systemWindowInsetTop, insets.systemWindowInsetRight, insets.systemWindowInsetBottom)
        insets
      }
    }
    host.setContentView(root)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && !dark) host.window.insetsController?.setSystemBarsAppearance(0, android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS)
    if (again || !moves) return
    root.alpha = 0f
    scroll.translationY = dp(120).toFloat()
    root.animate().alpha(1f).setDuration(200).start()
    scroll.animate().translationY(0f).setDuration(400).setInterpolator(PathInterpolator(0.2f, 0.8f, 0.2f, 1f)).start()
  }

  private fun add(view: View, top: Int = 0, height: Int = WRAP_CONTENT, to: LinearLayout = body) = to.addView(view, LinearLayout.LayoutParams(MATCH_PARENT, height).apply { topMargin = dp(top) })

  private fun label(text: CharSequence, size: Float, ink: Int, face: Int) = TextView(host).apply {
    this.text = text
    textSize = size
    setTextColor(color(ink))
    typeface = font(face)
    includeFontPadding = false
  }

  fun title(text: String) = add(label(text, 20f, R.color.vault_text, R.font.vault_bold).apply { if (Build.VERSION.SDK_INT >= 28) isAccessibilityHeading = true })
  fun caption(text: String, top: Int = 8) = add(label(text, 14f, R.color.vault_text3, R.font.vault_regular).apply { setLineSpacing(dp(4).toFloat(), 1f) }, top)

  fun warning(text: String) = add(
    label(text, 14f, R.color.vault_warning, R.font.vault_medium).apply {
      setLineSpacing(dp(4).toFloat(), 1f)
      background = shape(color(R.color.vault_warning_soft), 18)
      setPadding(dp(16), dp(14), dp(16), dp(14))
    },
    16,
  )

  /** Quadro com rótulo e valor em cada linha. */
  fun facts(vararg rows: Pair<String, String>) {
    val box = LinearLayout(host).apply {
      orientation = LinearLayout.VERTICAL
      background = shape(color(R.color.vault_bg), 18)
      setPadding(dp(16), dp(14), dp(16), dp(14))
    }
    rows.forEachIndexed { i, (name, value) ->
      add(label(name, 12.5f, R.color.vault_text3, R.font.vault_regular), if (i == 0) 0 else 12, to = box)
      add(label(value, 15f, R.color.vault_text, R.font.vault_medium), 4, to = box)
    }
    add(box, 16)
  }

  fun secret(text: String, again: () -> Unit): TextView {
    val value = label(text, 18f, R.color.vault_text, R.font.vault_mono).apply {
      setLineSpacing(dp(6).toFloat(), 1f)
      breakStrategy = android.graphics.text.LineBreaker.BREAK_STRATEGY_SIMPLE
    }
    val box = LinearLayout(host).apply {
      gravity = Gravity.CENTER_VERTICAL
      background = shape(color(R.color.vault_bg), 18)
      setPadding(dp(16), dp(8), dp(6), dp(8))
      minimumHeight = dp(72)
      addView(value, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
      addView(icon(R.drawable.vault_refresh, "Gerar outra", again))
    }
    add(box, 16)
    return value
  }

  /** Ação pequena; o texto é lido de novo depois do toque. */
  fun link(text: () -> String, run: () -> Unit) = add(
    label(text(), 14f, R.color.vault_ink, R.font.vault_medium).apply {
      gravity = Gravity.CENTER_VERTICAL
      foreground = ripple(14)
      setOnClickListener {
        run()
        this.text = text()
      }
    },
    0,
    dp(48),
  )

  fun input(hint: String, search: Boolean = false, changed: (String) -> Unit): EditText {
    val field = EditText(host).apply {
      this.hint = hint
      textSize = 16f
      typeface = font(R.font.vault_regular)
      setTextColor(color(R.color.vault_text))
      setHintTextColor(color(R.color.vault_text3))
      background = shape(color(R.color.vault_bg), 18)
      setPadding(dp(16), 0, dp(16), 0)
      gravity = Gravity.CENTER_VERTICAL
      isSingleLine = true
      inputType = InputType.TYPE_CLASS_TEXT or (if (search) InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS else InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS)
      // O teclado não aprende o que se digita aqui.
      imeOptions = android.view.inputmethod.EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING or android.view.inputmethod.EditorInfo.IME_ACTION_DONE
      if (search) {
        setCompoundDrawablesRelativeWithIntrinsicBounds(host.getDrawable(R.drawable.vault_search)!!.mutate().apply { setTint(color(R.color.vault_text3)) }, null, null, null)
        compoundDrawablePadding = dp(10)
      }
      addTextChangedListener(object : TextWatcher {
        override fun afterTextChanged(s: Editable) = changed(s.toString())
        override fun beforeTextChanged(s: CharSequence, a: Int, b: Int, c: Int) = Unit
        override fun onTextChanged(s: CharSequence, a: Int, b: Int, c: Int) = Unit
      })
    }
    add(field, 16, dp(52))
    return field
  }

  fun group(): LinearLayout = LinearLayout(host).apply { orientation = LinearLayout.VERTICAL }.also { add(it, 12) }

  fun note(to: LinearLayout, text: String) = add(label(text, 14f, R.color.vault_text3, R.font.vault_regular), 12, to = to)

  class Act(val icon: Int, val name: String, val run: () -> Unit)

  /** Linha de conta: letra, nome, usuário e, no fim, as ações. */
  fun row(to: LinearLayout, title: String, detail: String, acts: List<Act> = emptyList(), press: (() -> Unit)? = null) {
    val letter = label(title.trim().firstOrNull()?.uppercase() ?: "", 16f, R.color.vault_ink, R.font.vault_bold).apply {
      gravity = Gravity.CENTER
      background = shape(color(R.color.vault_bg), 14)
      importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
    }
    val text = LinearLayout(host).apply {
      orientation = LinearLayout.VERTICAL
      for ((i, t) in listOf(title, detail).filter { it.isNotEmpty() }.withIndex())
        add(label(t, if (i == 0) 16f else 13.5f, if (i == 0) R.color.vault_text else R.color.vault_text3, if (i == 0) R.font.vault_medium else R.font.vault_regular).apply { maxLines = 1; ellipsize = TextUtils.TruncateAt.END }, if (i == 0) 0 else 4, to = this)
    }
    val line = LinearLayout(host).apply {
      gravity = Gravity.CENTER_VERTICAL
      minimumHeight = dp(64)
      addView(letter, LinearLayout.LayoutParams(dp(42), dp(42)).apply { marginEnd = dp(12) })
      addView(text, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
      for (a in acts) addView(icon(a.icon, a.name, a.run))
      if (press != null) {
        foreground = ripple(14)
        setOnClickListener { press() }
      }
    }
    add(line, to = to)
  }

  private fun ripple(radius: Int) = RippleDrawable(ColorStateList.valueOf(color(R.color.vault_text) and 0x00FFFFFF or 0x14000000), null, shape(-1, radius))

  private fun icon(image: Int, name: String, run: () -> Unit) = ImageView(host).apply {
    setImageDrawable(host.getDrawable(image)!!.mutate().apply { setTint(color(R.color.vault_text2)) })
    scaleType = ImageView.ScaleType.CENTER
    contentDescription = name
    foreground = ripple(22)
    setOnClickListener { run() }
    layoutParams = LinearLayout.LayoutParams(dp(48), dp(48))
  }

  fun pair(no: String, onNo: () -> Unit, yes: String, onYes: () -> Unit) {
    val line = LinearLayout(host)
    line.addView(button(no, R.color.vault_bg, R.color.vault_text, onNo), LinearLayout.LayoutParams(0, dp(52), 1f).apply { marginEnd = dp(10) })
    line.addView(button(yes, R.color.vault_accent, R.color.vault_on_accent, onYes), LinearLayout.LayoutParams(0, dp(52), 1f))
    add(line, 20)
  }

  private fun button(text: String, fill: Int, ink: Int, run: () -> Unit) = label(text, 16f, ink, R.font.vault_medium).apply {
    gravity = Gravity.CENTER
    maxLines = 2
    background = shape(color(fill), 18)
    foreground = ripple(18)
    isClickable = true
    isFocusable = true
    accessibilityDelegate = object : View.AccessibilityDelegate() {
      override fun onInitializeAccessibilityNodeInfo(v: View, info: android.view.accessibility.AccessibilityNodeInfo) {
        super.onInitializeAccessibilityNodeInfo(v, info)
        info.className = "android.widget.Button"
      }
    }
    setOnClickListener { run() }
    setOnTouchListener { v, e ->
      if (moves) when (e.action) {
        MotionEvent.ACTION_DOWN -> v.animate().scaleX(.96f).scaleY(.96f).setDuration(90).start()
        MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> v.animate().scaleX(1f).scaleY(1f).setDuration(200).start()
      }
      false
    }
  }
}
