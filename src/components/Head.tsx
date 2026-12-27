import React, { useEffect } from "react";
import { headManager } from "../head";

export interface HeadProps {
  title?: string;
  description?: string;
  themeColor?: string;
  children?: React.ReactNode;
}

/**
 * مكون الـ Head لإدارة وسوم الرأس في واجهة رياكت
 */
export const Head: React.FC<HeadProps> = ({ title, description, themeColor, children }) => {
  useEffect(() => {
    if (title) headManager.setTitle(title);
    if (description) headManager.setDescription(description);
    if (themeColor) headManager.setThemeColor(themeColor);
  }, [title, description, themeColor]);

  return <>{children}</>;
};

export default Head;
