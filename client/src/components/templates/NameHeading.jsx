import {createContext, createElement, useContext} from "react";

/** The name on a resume is its main heading. Small previews set this to "h2", because the page around them has its own. */
export const NameLevel = createContext("h1");

export default function NameHeading(props) {
  return createElement(useContext(NameLevel), props);
}
