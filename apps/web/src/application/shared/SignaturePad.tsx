import { useEffect, useId, useRef } from "react";
import "./SignaturePad.css";

type Props = { label: string; value: string; onChange: (signature: string) => void; disabled?: boolean };

export function SignaturePad({ label, value, onChange, disabled = false }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const helpId = useId();
  const drawing = useRef(false);
  const hasInk = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    hasInk.current = false;
    if (value) {
      const image = new Image();
      image.onload = () => { context.drawImage(image, 0, 0, canvas.width, canvas.height); hasInk.current = true; };
      image.src = value;
    }
  }, [value]);

  function point(event: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return { x: ((event.clientX - rect.left) / rect.width) * canvas.width, y: ((event.clientY - rect.top) / rect.height) * canvas.height };
  }

  function start(event: React.PointerEvent<HTMLCanvasElement>) {
    if (disabled) return;
    const canvas = canvasRef.current!;
    const context = canvas.getContext("2d");
    if (!context) return;
    canvas.setPointerCapture(event.pointerId);
    const { x, y } = point(event);
    context.beginPath(); context.moveTo(x, y); context.lineTo(x + 0.1, y + 0.1);
    context.strokeStyle = "#102a56"; context.lineWidth = 3; context.lineCap = "round"; context.stroke();
    drawing.current = true; hasInk.current = true;
  }

  function move(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    const context = canvasRef.current?.getContext("2d");
    if (!context) return;
    const { x, y } = point(event); context.lineTo(x, y); context.stroke();
  }

  function finish(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    drawing.current = false;
    if (canvasRef.current?.hasPointerCapture(event.pointerId)) canvasRef.current.releasePointerCapture(event.pointerId);
    if (hasInk.current && canvasRef.current) onChange(canvasRef.current.toDataURL("image/png"));
  }

  function clear() {
    const canvas = canvasRef.current;
    canvas?.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    drawing.current = false; hasInk.current = false; onChange("");
  }

  return <div className="signature-field"><div className="signature-label-row"><span>{label}</span><button type="button" className="text-action signature-clear" onClick={clear} disabled={disabled || !value}>Clear</button></div><canvas ref={canvasRef} width={480} height={140} aria-label={`${label}; sign using mouse, pen or touch`} aria-describedby={helpId} onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} /><small id={helpId}>Sign with your mouse, pen, or finger.</small></div>;
}
