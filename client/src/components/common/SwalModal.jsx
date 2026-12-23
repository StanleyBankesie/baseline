import React, { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Swal from "sweetalert2";

/**
 * Renders React children inside a genuine SweetAlert2 dialog (Swal.fire),
 * preserving SweetAlert2 animations, backdrop, focus management, and keyboard
 * dismissal while keeping full React state/reactivity and custom UI design.
 */
export default function SwalModal({
  open,
  onClose,
  width = "32rem",
  allowOutsideClick = true,
  allowEscapeKey = true,
  children,
}) {
  const reactId = useId();
  const hostId = `swal-react-host-${reactId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [hostEl, setHostEl] = useState(null);
  const onCloseRef = useRef(onClose);
  const programmaticCloseRef = useRef(false);
  const activeRef = useRef(false);

  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) {
      if (activeRef.current) {
        programmaticCloseRef.current = true;
        activeRef.current = false;
        setHostEl(null);
        if (Swal.isVisible()) {
          Swal.close();
        }
      }
      return;
    }

    programmaticCloseRef.current = false;
    activeRef.current = true;

    Swal.fire({
      html: `<div id="${hostId}" class="w-full text-left"></div>`,
      width,
      padding: 0,
      background: "transparent",
      showConfirmButton: false,
      showCancelButton: false,
      showCloseButton: false,
      allowOutsideClick,
      allowEscapeKey,
      backdrop: "rgba(15, 23, 42, 0.55)",
      focusConfirm: false,
      customClass: {
        container: "!z-[1060] !p-4",
        popup: "!p-0 !bg-transparent !shadow-none !overflow-visible !max-w-full",
        htmlContainer: "!m-0 !p-0 !text-left !overflow-visible",
      },
      didOpen: () => {
        const el = document.getElementById(hostId);
        if (el) setHostEl(el);
      },
      willClose: () => {
        setHostEl(null);
      },
    }).then(() => {
      activeRef.current = false;
      setHostEl(null);
      if (!programmaticCloseRef.current) {
        onCloseRef.current?.();
      }
      programmaticCloseRef.current = false;
    });

    return () => {
      if (activeRef.current) {
        programmaticCloseRef.current = true;
        activeRef.current = false;
        setHostEl(null);
        if (Swal.isVisible()) {
          Swal.close();
        }
      }
    };
  }, [open, hostId, width, allowOutsideClick, allowEscapeKey]);

  if (!open || !hostEl) return null;
  return createPortal(children, hostEl);
}
