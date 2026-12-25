/** What is shown in place of a figure while amounts are hidden. */
export const MASK = "XXXX";

let hidden = false;
/** Read by every money formatter, so a hidden figure is never drawn at all. */
export const amountsHidden = () => hidden;
export const setAmountsHidden = (value: boolean) => {
  hidden = value;
};
