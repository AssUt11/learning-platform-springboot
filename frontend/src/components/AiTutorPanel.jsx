import { useEffect, useRef, useState } from "react";
import { BrainCircuit, Send, Square, ThumbsDown, ThumbsUp, UserRound, X } from "lucide-react";
import ZhixiaoduIcon from "./ZhixiaoduIcon";
import { cancelAiTutorRequest, sendAiTutorFeedback, streamAiTutor } from "../api/aiTutor";
import InkResponse from "./InkResponse";
import CoursewareSources from "./CoursewareSources";
import useTranscriptScroll from "../utils/useTranscriptScroll";
import AIModelSelector from "./AIModelSelector";

export default function AiTutorPanel({ courseId, lessonId, courseTitle, lessonTitle, open, onClose }) {
  const [conversationId, setConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [modelStatus, setModelStatus] = useState(null);
  const [requestId, setRequestId] = useState(null);
  const [error, setError] = useState("");
  const [knowledgeSource, setKnowledgeSource] = useState("mysql");
  const [feedback, setFeedback] = useState({});
  const abortRef = useRef(null);
  const completedRef = useRef(false);
  const requestIdRef = useRef(null);
  const transcript = useTranscriptScroll(open && messages.length > 0);

  useEffect(() => {
    const activeRequest = requestIdRef.current;
    abortRef.current?.abort();
    if (activeRequest) cancelAiTutorRequest(activeRequest).catch(() => {});
    abortRef.current = null;
    requestIdRef.current = null;
    setConversationId(null);
    setMessages([]);
    setInput("");
    setError("");
    setKnowledgeSource("mysql");
    setFeedback({});
    setStreaming(false);
    setRequestId(null);
    transcript.followLatest();
  }, [courseId, lessonId]);

  useEffect(
    () => () => {
      const activeRequest = requestIdRef.current;
      abortRef.current?.abort();
      if (activeRequest) cancelAiTutorRequest(activeRequest).catch(() => {});
    },
    []
  );

  const submit = async (event) => {
    event.preventDefault();
    const question = input.trim();
    if (!question || streaming || !courseId || !lessonId || modelStatus?.available === false) return;
    setInput("");
    setError("");
    setStreaming(true);
    setRequestId(null);
    requestIdRef.current = null;
    completedRef.current = false;
    setMessages((current) => [
      ...current,
      { role: "user", content: question },
      { role: "assistant", content: "", generating: true }
    ]);
    const controller = new AbortController();
    abortRef.current = controller;
    transcript.followLatest();
    try {
      await streamAiTutor(
        {
          conversationId,
          courseId,
          lessonId,
          message: question,
          mode: "GUIDED_EXPLANATION"
        },
        {
          signal: controller.signal,
          onEvent: (name, data) => {
            if (abortRef.current === controller && !controller.signal.aborted)
              handleEvent(name, data);
          }
        }
      );
      if (abortRef.current === controller && !completedRef.current) {
        setError("回答连接提前结束，请重新提问。");
        markAssistantStopped();
      }
    } catch (streamError) {
      if (abortRef.current === controller && streamError?.name !== "AbortError") {
        setError(streamError?.message || "AI 回答暂时不可用。");
        markAssistantStopped();
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setStreaming(false);
      }
    }
  };

  const handleEvent = (event, data) => {
    if (event === "conversation.created") {
      setConversationId(data.conversationId);
      if (data.requestId) {
        setRequestId(data.requestId);
        requestIdRef.current = data.requestId;
      }
    }
    if (event === "message.started") {
      setRequestId(data.requestId);
      requestIdRef.current = data.requestId;
      setKnowledgeSource(data.knowledgeSource || "mysql");
    }
    if (event === "message.delta") {
      setMessages((current) =>
        updateLastAssistant(current, (message) => ({
          ...message,
          content: `${message.content || ""}${data.content || ""}`
        }))
      );
    }
    if (event === "citation.added") {
      setMessages((current) =>
        updateLastAssistant(current, (message) => ({
          ...message,
          sources: [...(message.sources || []), data]
        }))
      );
    }
    if (event === "message.completed") {
      completedRef.current = true;
      requestIdRef.current = null;
      setMessages((current) =>
        updateLastAssistant(current, (message) => ({
          ...message,
          generating: false,
          status: "completed",
          messageId: data.messageId,
          neo4jUsed: !!data.neo4jUsed
        }))
      );
      setStreaming(false);
    }
    if (event === "error") {
      completedRef.current = true;
      requestIdRef.current = null;
      setError(data.message || "AI 回答生成失败。");
      markAssistantStopped();
      setStreaming(false);
    }
  };

  const stop = async () => {
    const activeRequest = requestIdRef.current || requestId;
    abortRef.current?.abort();
    abortRef.current = null;
    requestIdRef.current = null;
    completedRef.current = true;
    markAssistantStopped("cancelled");
    setStreaming(false);
    if (activeRequest) await cancelAiTutorRequest(activeRequest).catch(() => null);
  };

  const rate = async (messageId, rating) => {
    if (!messageId) return;
    try {
      await sendAiTutorFeedback(messageId, rating);
      setFeedback((current) => ({ ...current, [messageId]: rating }));
    } catch (feedbackError) {
      setError(feedbackError?.message || "反馈保存失败。");
    }
  };

  const markAssistantStopped = (status = "failed") => {
    setMessages((current) =>
      updateLastAssistant(current, (message) => ({ ...message, generating: false, status }))
    );
  };

  return (
    <div className="ai-tutor-panel">
      <header className="ai-tutor-head">
        <BrainCircuit className="ai-tutor-mark" size={20} aria-hidden="true" />
        <div>
          <h2>知小度</h2>
          <span title={lessonTitle}>{lessonTitle || "当前课时"}</span>
        </div>
        <button className="ai-tutor-dismiss" type="button" aria-label="收起 知小度" onClick={onClose}>
          <X size={18} aria-hidden="true" />
        </button>
      </header>

      <div className="ai-tutor-modelbar">
        <details className="ai-tutor-settings">
          <summary>模型设置</summary>
          <AIModelSelector compact disabled={streaming} onStatusChange={setModelStatus} />
        </details>
        <small className={knowledgeSource.includes("neo4j") ? "graph-on" : ""}>
          {knowledgeSource.includes("neo4j") ? "Neo4j 图谱增强" : "课程资料模式"}
        </small>
      </div>

      <div
        className="ai-tutor-messages"
        ref={transcript.viewportRef}
        onScroll={transcript.onScroll}
        aria-live="polite"
        aria-busy={streaming}
      >
        <div ref={transcript.contentRef}>
          {!messages.length && (
            <div className="ai-tutor-empty">
              <ZhixiaoduIcon size={24} className="zhixiaodu-icon" />
              <div>
                <strong>有什么没听懂？</strong>
                <p>我会结合 {courseTitle || "本课程"} 的当前课时和知识图谱给出提示与例子。</p>
                <div className="ai-tutor-starters" aria-label="提问示例">
                  <button type="button" disabled={streaming} onClick={() => setInput(`请解释「${lessonTitle || "本节课"}」的核心概念，并给一个例子。`)}>解释本节核心概念</button>
                  <button type="button" disabled={streaming} onClick={() => setInput(`围绕「${lessonTitle || "本节课"}」给我一道练习题，先不要透露答案。`)}>给我一道练习题</button>
                </div>
              </div>
            </div>
          )}
          {messages.map((message, index) => (
            <article
              className={`ai-tutor-message ${message.role}`}
              key={`${message.role}-${index}`}
            >
              <div>
                {message.role === "assistant" ? <ZhixiaoduIcon size={17} className="zhixiaodu-icon" /> : <UserRound size={17} />}
              </div>
              <section>
                <strong>{message.role === "assistant" ? "AI 助教" : "我"}</strong>
                {message.role === "assistant" ? (
                  <InkResponse
                    content={message.content}
                    generating={message.generating}
                    status={message.status}
                  />
                ) : (
                  <p>{message.content}</p>
                )}
                <CoursewareSources sources={message.sources} courseId={courseId} lessonId={lessonId} />
                {message.role === "assistant" && message.messageId && (
                  <footer>
                    <button
                      className={feedback[message.messageId] === 1 ? "active" : ""}
                      onClick={() => rate(message.messageId, 1)}
                      aria-label="回答有帮助"
                    >
                      <ThumbsUp size={13} />
                    </button>
                    <button
                      className={feedback[message.messageId] === -1 ? "active" : ""}
                      onClick={() => rate(message.messageId, -1)}
                      aria-label="回答需改进"
                    >
                      <ThumbsDown size={13} />
                    </button>
                  </footer>
                )}
              </section>
            </article>
          ))}
        </div>
      </div>

      {error && <p className="ai-tutor-error" role="alert">{error}</p>}
      <form className="ai-tutor-form" onSubmit={submit}>
        <textarea
          value={input}
          onChange={(event) => setInput(event.target.value.slice(0, 1000))}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
          placeholder="针对当前课时提问"
          aria-label="针对当前课时提问"
          title="Enter 发送，Shift+Enter 换行"
          rows={2}
          disabled={streaming}
          maxLength={1000}
        />
        {streaming ? (
          <button className="stop" type="button" onClick={stop}>
            <Square size={15} />
            停止
          </button>
        ) : (
          <button type="submit" disabled={!input.trim() || modelStatus?.available === false}>
            <Send size={15} />
            发送
          </button>
        )}
      </form>
      <p className="ai-tutor-disclaimer">
        AI 内容可能有误，请结合课件和教师讲解判断。AI 不会修改成绩或学习记录。
      </p>
    </div>
  );
}

function updateLastAssistant(messages, updater) {
  const next = [...messages];
  for (let index = next.length - 1; index >= 0; index -= 1) {
    if (next[index].role === "assistant") {
      next[index] = updater(next[index]);
      break;
    }
  }
  return next;
}
