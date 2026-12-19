export default function ErrorNotice({ message, children }) {
  if (!message) return null;
  return (
    <p role="alert">
      {message}
      {children && <> {children}</>}
    </p>
  );
}
