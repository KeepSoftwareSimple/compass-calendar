import {
  AuthChoiceButton,
  type AuthChoiceButtonProps,
} from "@web/components/AuthModal/components/AuthChoiceButton";
import { AppleLogo } from "@web/components/Icons/AppleLogo";

export const AppleButton = ({
  label = "Continue with Apple",
  style,
  ...props
}: Omit<AuthChoiceButtonProps, "label"> & { label?: string }) => (
  <AuthChoiceButton
    icon={<AppleLogo size={18} />}
    label={label}
    style={{
      fontFamily:
        "-apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif",
      ...style,
    }}
    {...props}
  />
);
