type FormFeedbackProps = {
  message?: string;
  success?: boolean;
};

export function FormFeedback({ message, success = false }: FormFeedbackProps) {
  if (!message) {
    return null;
  }

  return (
    <p
      className={success ? "text-sm text-emerald-800" : "text-sm text-red-700"}
      role={success ? "status" : "alert"}
    >
      {message}
    </p>
  );
}
