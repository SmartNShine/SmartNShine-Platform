import ModernFresherTheme from "./ModernFresherTheme";
import "./ElectronicsTelecommunicationTheme.css";

// Reuse the existing education/project layout with a small engineering treatment.
export default function ElectronicsTelecommunicationTheme(props) {
  return (
    <div className="entc-portfolio" style={{ "--entc-accent": props.accentColor || "#0284c7" }}>
      <ModernFresherTheme {...props} engineering />
    </div>
  );
}
