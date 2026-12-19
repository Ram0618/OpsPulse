import { useRef, useLayoutEffect } from 'react';
export default function ServiceDialog({ title, busy, onClose, children }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="service-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <h2 id="service-dialog-title">{title}</h2>
      {children}
    </dialog>
  );
}
