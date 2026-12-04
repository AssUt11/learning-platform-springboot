export default function PageLoading() {
  return (
    <main className="route-loading" role="status" aria-label="正在打开页面">
      <p>正在打开学习空间…</p>
      <div aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
    </main>
  );
}
