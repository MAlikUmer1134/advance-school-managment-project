import { createContext, useContext } from "react";

export const UXContext = createContext(null);
export const useUX = () => useContext(UXContext);
