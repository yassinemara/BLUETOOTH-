import React, { useEffect } from "react";
import { bodyManager } from "../body";

export interface BodyProps {
  theme?: "dark" | "light";
  dir?: "rtl" | "ltr";
  className?: string;
  children: React.ReactNode;
}

/**
 * مكون الـ Body لتغليف واجهة التطبيق وضبط الـ Layout والاتجاه والثيم
 */
export const Body: React.FC<BodyProps> = ({
  theme = "light",
  dir = "rtl",
  className = "",
  children,
}) => {
  useEffect(() => {
    bodyManager.initBody();
    bodyManager.setTheme(theme);
    bodyManager.setDirection(dir);
  }, [theme, dir]);

  return (
    <div
      id="app-body-container"
      className={`min-h-screen w-full flex flex-col font-sans transition-colors duration-200 ${className}`}
      dir={dir}
    >
      {children}
    </div>
  );
};

export default Body;
