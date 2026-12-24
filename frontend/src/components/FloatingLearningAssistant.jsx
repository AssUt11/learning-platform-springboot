import { prefetchPage } from "../utils/pageModules";
import ZhixiaoduIcon from "./ZhixiaoduIcon";
import "../floating-learning-assistant.css";

export default function FloatingLearningAssistant({ onNavigate, active = false, className = "topbar-ai-entry" }) {
  return (
    <button
      className={`${className}${active ? " active" : ""}`}
      data-button-style="tile"
      type="button"
      aria-label="知小度"
      aria-current={active ? "page" : undefined}
      title="打开知小度"
      onClick={() => onNavigate("chat")}
      onMouseEnter={() => prefetchPage("chat")}
      onFocus={() => prefetchPage("chat")}
    >
      <ZhixiaoduIcon size={18} />
      <span>知小度</span>
    </button>
  );
}
