// Glife IA (tela /ia, aberta pelo toque no mascote ou pelo expandir do balão): conversa com o agente. As mensagens
// do Glife levam o mascote ao lado, que mexe os olhos enquanto ele digita; o microfone dita no campo vazio. Ações aparecem como cartão com "Desfazer"; lixeira, dinheiro e lote
// pedem "Confirmar?" antes. O texto do usuário sai mascarado (ver agentTransport) e a resposta é mostrada com os
// dados reais repostos.
import { parseAttachmentPart } from "@glife/domain/ai";
import type { UIMessage } from "ai";
import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import {
  ArrowUp,
  BookOpen,
  ChevronLeft,
  Copy,
  Mic,
  NotebookPen,
  RefreshCw,
  SquarePen,
  Square,
  X,
} from "lucide-react-native";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Platform, Pressable, ScrollView, View, type ScrollViewInstance } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { SafeAreaView } from "react-native-safe-area-context";

import { aiContext } from "@/shared/lib/aiPrompt";
import { goBackOr } from "@/shared/navigation/backNavigation";
import {
  Alert,
  Card,
  Icon,
  IconButton,
  Input,
  Mascot,
  Text,
  makeStyles,
  moduleColors,
  moduleHue,
  useTheme,
  useToast,
} from "@/shared/ui";

import { ActionCard } from "../components/ActionCard";
import {
  AttachButton,
  AttachmentChips,
  AttachmentTag,
  useAttachments,
} from "../components/Attachments";
import { contextChipLabel, pendingContextAttachments } from "../components/chatContext";
import { ConfirmCard } from "../components/ConfirmCard";
import { GlifeAvatar, TypingDots } from "../components/GlifeBubble";
import { useAiChat } from "../AiChatProvider";
import { voice, type VoiceSession } from "../data/speech";

const MESSAGE_MAX = 2000;

type Part = UIMessage["parts"][number];
const toolCallIdOf = (p: Part) =>
  p.type.startsWith("tool-")
    ? (p as { toolCallId?: string }).toolCallId
    : undefined;

export function AiChatScreen() {
  const s = useStyles();
  const t = useTheme();
  const chat = useAiChat();
  const [text, setText] = useState("");
  const messagesScroll = useRef<ScrollViewInstance>(null);
  const nearBottom = useRef(true);
  const files = useAttachments();
  const toast = useToast();
  const busy = chat.status === "submitted" || chat.status === "streaming";
  // sobre o que é a conversa (ex.: o capítulo do leitor); o X tira o trecho
  const context = useSyncExternalStore(aiContext.subscribe, aiContext.get, aiContext.get);
  const pink = moduleColors(moduleHue.bible, t.scheme);
  // ditado no campo: o texto ouvido aparece no campo; enviar termina e manda
  const [rec, setRec] = useState<Promise<VoiceSession | null> | null>(null);
  const recRef = useRef(rec);
  useEffect(() => {
    recRef.current = rec;
  }, [rec]);
  useEffect(() => () => void recRef.current?.then((v) => v?.cancel()), []);

  const send = (value = text) => {
    const v = value.trim().slice(0, MESSAGE_MAX);
    if ((!v && !files.items.length) || busy || files.reading) return;
    nearBottom.current = true;
    chat.clearError();
    void chat.send(v, [...pendingContextAttachments(context, chat.messages), ...files.items]);
    setText("");
    files.clear();
  };

  const startDictation = () => {
    setText("");
    setRec(
      voice
        .start(setText, (message) => toast({ message }))
        .then((r) => {
          if (r.session) return r.session;
          setRec(null);
          toast({
            message:
              r.status === "denied"
                ? "Sem acesso ao microfone. Digite o pedido."
                : "Ditado indisponível aqui. Digite o pedido.",
          });
          return null;
        }),
    );
  };
  const sendDictation = () => {
    const pending = rec;
    setRec(null);
    void pending?.then(async (v) => {
      if (!v) return;
      const said = (await v.finish()).trim();
      if (said) send(said);
      else setText("");
    });
  };
  const cancelDictation = () => {
    const pending = rec;
    setRec(null);
    setText("");
    void pending?.then((v) => v?.cancel());
  };
  const empty = !text.trim() && !files.items.length;
  const saveNote = (body: string) =>
    router.push({ pathname: "/nota/nova", params: { titulo: context ? `Glife · ${context.label}` : "Conversa com o Glife", corpo: body } });
  const copy = (body: string) =>
    void Clipboard.setStringAsync(body).then(
      () => toast({ message: "Resposta copiada" }),
      () => toast({ message: "Não deu para copiar a resposta." }),
    );
  const lastReply = [...chat.messages].reverse().find((m) => m.role !== "user");

  const last = chat.messages[chat.messages.length - 1];
  const thinking =
    busy &&
    (!last ||
      last.role === "user" ||
      !last.parts.some((p) => p.type === "text" && p.text.trim()));

  return (
    <SafeAreaView style={s.root} edges={['top', 'left', 'right', 'bottom']}>
      <KeyboardAvoidingView style={s.frame} behavior="height" automaticOffset enabled={Platform.OS !== 'web'}>
        <View style={s.header}>
          <IconButton
            icon={ChevronLeft}
            label="Voltar"
            variant="ghost"
            onPress={() => goBackOr("/")}
          />
          <Mascot
            size={t.size.iconButton - t.space[2.5]}
            activity={busy ? "typing" : "peek"}
          />
          <View style={s.grow}>
            <Text variant="heading" accessibilityRole="header">
              Glife IA
            </Text>
            <Text
              variant="caption"
              tone="tertiary"
              accessibilityLiveRegion="polite"
            >
              {busy ? "digitando…" : "Lê e organiza suas notas e sua agenda"}
            </Text>
          </View>
          <IconButton
            icon={SquarePen}
            label="Nova conversa"
            onPress={chat.newConversation}
          />
        </View>
        <ScrollView ref={messagesScroll} style={s.viewport} contentContainerStyle={[s.messages, chat.messages.length === 0 && s.initialMessages]}
          scrollEnabled={chat.messages.length > 0}
          keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" showsVerticalScrollIndicator={false}
          onScroll={(e) => { const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent; nearBottom.current = contentSize.height - contentOffset.y - layoutMeasurement.height <= t.layout.blockGap * 2; }}
          scrollEventThrottle={t.motion.tap}
          onLayout={() => { if (nearBottom.current) messagesScroll.current?.scrollToEnd({ animated: false }); }}
          onContentSizeChange={() => { if (nearBottom.current) messagesScroll.current?.scrollToEnd({ animated: false }); }}>

      {context && (
        <View style={[s.context, { backgroundColor: pink.soft }]}>
          <Icon icon={BookOpen} size={t.icon.small} rawColor={pink.strong} />
          <Text variant="chip" numberOfLines={1} style={[s.contextText, { color: pink.strong }]}>
            {contextChipLabel(context)}
          </Text>
          <Pressable onPress={() => aiContext.set(null)} accessibilityRole="button" accessibilityLabel={context.attachments.length ? "Perguntar sem trecho" : "Tirar o assunto"} hitSlop={t.touch.hitSlop} style={s.contextX}>
            <Icon icon={X} size={t.icon.small} rawColor={pink.strong} />
          </Pressable>
        </View>
      )}

      {chat.messages.length === 0 && (
        <View style={s.empty}>
          <Mascot size={t.size.mascot} eyes={t.colors.bg} />
          <Text variant="heading" align="center">Como posso ajudar?</Text>
          <Text tone="secondary" align="center" style={s.description}>
            Crio notas, lembretes e eventos, encontro o que você guardou e organizo sua agenda.
          </Text>
        </View>
      )}

      {chat.messages.map((m) =>
        m.role === "user" ? (
          <View key={m.id} style={s.mineGroup}>
            <View style={[s.bubble, s.mine]}>
              <Text tone="onAccent">
                {m.parts
                  .map((p) =>
                    p.type === "text" && !parseAttachmentPart(p.text)
                      ? p.text
                      : "",
                  )
                  .join("")}
              </Text>
            </View>
            {m.parts.map((p, i) => {
              const file =
                p.type === "text" ? parseAttachmentPart(p.text) : null;
              return file ? (
                <AttachmentTag
                  key={i}
                  name={file.name}
                  size={file.text.length}
                />
              ) : null;
            })}
          </View>
        ) : (
          <View key={m.id} style={s.glifeRow}>
            <GlifeAvatar activity={busy && m === last ? "typing" : "rest"} />
            <View style={s.reply}>
            {m.parts.map((p, i) => {
              if (p.type === "text" && p.text.trim()) {
                return (
                  <Card key={i} padding="sm" style={s.bubble}>
                    <Text>{chat.unmask(p.text)}</Text>
                  </Card>
                );
              }
              const callId = toolCallIdOf(p);
              const entry = callId ? chat.actions[callId] : undefined;
              return entry ? (
                <ActionCard key={i} entry={entry} onUndo={chat.undo} />
              ) : null;
            })}
            {(() => {
              const body = chat.unmask(m.parts.map((p) => (p.type === "text" ? p.text : "")).join("").trim());
              if (!body || (busy && m === last)) return null;
              return (
                <View style={s.answerActions}>
                  <Pressable onPress={() => saveNote(body)} accessibilityRole="button" accessibilityLabel="Salvar a resposta como nota" style={({ pressed }) => [s.save, pressed && s.pressed]}>
                    <Icon icon={NotebookPen} size={t.icon.small} color="tonalInk" />
                    <Text variant="chip" tone="tonal" style={s.saveText}>Salvar nota</Text>
                  </Pressable>
                  <IconButton icon={Copy} label="Copiar resposta" variant="ghost" color="textTertiary" size={t.size.iconButtonSmall} onPress={() => copy(body)} />
                  {m === lastReply && !busy && (
                    <IconButton icon={RefreshCw} label="Gerar outra resposta" variant="ghost" color="textTertiary" size={t.size.iconButtonSmall} onPress={() => { chat.clearError(); void chat.regenerate(); }} />
                  )}
                </View>
              );
            })()}
            </View>
          </View>
        ),
      )}

      {chat.pending && <ConfirmCard pending={chat.pending} />}

      {thinking && !chat.pending && (
        <View style={s.glifeRow}>
          <GlifeAvatar activity="typing" />
          <Card padding="sm" style={s.bubble}>
            <TypingDots />
          </Card>
        </View>
      )}

      {chat.limitReached && (
        <Alert tone="info">
          A Glife IA fez muitas ações seguidas e parou para você conferir. Diga
          se quer continuar.
        </Alert>
      )}

      {chat.error && <Alert tone="danger">{chat.error}</Alert>}
        </ScrollView>
        <View style={s.footer}>
          <AttachmentChips items={files.items} onRemove={files.remove} />
          <View style={s.composer}>
            {rec ? (
              <IconButton
                icon={X}
                label="Cancelar ditado"
                onPress={cancelDictation}
              />
            ) : (
              <AttachButton
                onPress={() => void files.add()}
                reading={files.reading}
                disabled={busy || files.full}
              />
            )}
            <View style={s.grow}>
              <Input
                placeholder={rec ? "Pode falar…" : "Escreva ou fale…"}
                value={text}
                onChangeText={setText}
                onSubmitEditing={() => send()}
                returnKeyType="send"
                maxLength={MESSAGE_MAX}
                editable={!rec}
                accessibilityLabel="Mensagem para a Glife IA"
              />
            </View>
            {busy ? (
              <IconButton icon={Square} label="Parar" onPress={chat.stop} />
            ) : rec ? (
              <IconButton
                icon={ArrowUp}
                label="Enviar"
                variant="accent"
                onPress={sendDictation}
              />
            ) : empty ? (
              <IconButton icon={Mic} label="Falar" onPress={startDictation} />
            ) : (
              <IconButton
                icon={ArrowUp}
                label="Enviar"
                variant="accent"
                onPress={() => send()}
                disabled={files.reading}
              />
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.colors.bg },
  frame: { flex: 1, minHeight: 0 },
  viewport: { flex: 1, minHeight: 0 },
  messages: { flexGrow: 1, width: "100%", maxWidth: t.layout.contentMaxWidth, alignSelf: "center", paddingHorizontal: t.layout.gutter, paddingVertical: t.space[4], gap: t.layout.blockGap },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: t.space[3],
    paddingVertical: t.space[2],
    paddingHorizontal: t.layout.gutter,
    width: "100%",
    maxWidth: t.layout.contentMaxWidth,
    alignSelf: "center",
  },
  grow: { flex: 1, minWidth: 0 },
  initialMessages: { flex: 1, minHeight: 0, paddingVertical: 0 },
  empty: { flex: 1, minHeight: 0, alignItems: 'center', justifyContent: 'center', gap: t.space[4] },
  context: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: t.space[1.5], height: t.space[8], paddingLeft: t.space[2.5], paddingRight: t.space[1.5], borderRadius: t.radius.segment, maxWidth: '100%' },
  contextText: { flexShrink: 1, fontFamily: t.type.amount.font },
  contextX: { width: t.space[6], height: t.space[6], alignItems: 'center', justifyContent: 'center' },
  answerActions: { flexDirection: 'row', alignItems: 'center', gap: t.space[1.5] },
  save: { flexDirection: 'row', alignItems: 'center', gap: t.space[1.5], height: t.size.iconButtonSmall, paddingHorizontal: t.space[3], borderRadius: t.radius.full, backgroundColor: t.colors.tonal },
  saveText: { fontFamily: t.type.amount.font },
  pressed: { opacity: t.opacity.pressed },
  description: { maxWidth: t.layout.emptyTextMax },
  bubble: { maxWidth: t.layout.chatBubbleMaxWidth, alignSelf: "flex-start" },
  mine: {
    alignSelf: "flex-end",
    backgroundColor: t.colors.accent,
    borderRadius: t.radius.field,
    paddingHorizontal: t.space[4],
    paddingVertical: t.space[2.5],
  },
  glifeRow: { flexDirection: "row", alignItems: "flex-end", gap: t.space[2] },
  reply: { flex: 1, gap: t.space[2], alignItems: "flex-start" },
  footer: { gap: t.space[2], width: "100%", maxWidth: t.layout.contentMaxWidth, alignSelf: "center", paddingHorizontal: t.layout.gutter, paddingVertical: t.space[3] },
  composer: { flexDirection: "row", alignItems: "center", gap: t.space[2] },
  mineGroup: { alignItems: "flex-end", gap: t.space[1] },
}));
