import { Component } from "react";
import { recordClientFailure } from "../utils/clientDiagnostics";

export default class AppErrorBoundary extends Component {
  state = { errorId: "" };

  static getDerivedStateFromError() {
    return { errorId: `ZD-${Date.now().toString(36).toUpperCase()}` };
  }

  componentDidCatch(error) {
    recordClientFailure("render", error, this.state.errorId);
  }

  componentDidUpdate(previous) {
    if (this.state.errorId && previous.resetKey !== this.props.resetKey) {
      this.setState({ errorId: "" });
    }
  }

  render() {
    if (!this.state.errorId) return this.props.children;
    return (
      <main className="page-recovery" role="alert">
        <h1>当前页面暂时无法显示</h1>
        <p>请重新加载页面。已保存的学习记录可以在登录后继续查看。</p>
        <div>
          <button type="button" onClick={() => window.location.reload()}>
            重新加载
          </button>
          <a href="/home">返回首页</a>
        </div>
        <small>问题编号 {this.state.errorId}</small>
      </main>
    );
  }
}
