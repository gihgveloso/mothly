export function ComingSoon({ title, line }: { title: string; line: string }) {
  return (
    <section className="soon">
      <h1>{title}</h1>
      <p className="soon-tag">Coming soon</p>
      <p>{line}</p>
    </section>
  )
}
