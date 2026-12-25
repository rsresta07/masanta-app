/** Our own small native module (Android only). It is null in Expo Go, on an iPhone and in the browser. */
import { requireOptionalNativeModule } from "expo";

interface AllFilesAccess {
  isSupported(): boolean;
  isAllowed(): boolean;
  openSettings(): void;
}

export default requireOptionalNativeModule<AllFilesAccess>("AllFilesAccess");
