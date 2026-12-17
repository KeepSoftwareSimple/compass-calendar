import {
  AuthChoiceButton,
  type AuthChoiceButtonProps,
} from "@web/components/AuthModal/components/AuthChoiceButton";
import { GoogleLogo } from "@web/components/Icons/GoogleLogo";

export const GoogleButton = ({
  label = "Sign in with Google",
  ...props
}: Omit<AuthChoiceButtonProps, "label"> & { label?: string }) => (
  <AuthChoiceButton icon={<GoogleLogo size={18} />} label={label} {...props} />
);
