import {
  AuthChoiceButton,
  type AuthChoiceButtonProps,
} from "@web/components/AuthModal/components/AuthChoiceButton";
import { MicrosoftLogo } from "@web/components/Icons/MicrosoftLogo";

export const MicrosoftButton = ({
  label = "Connect Microsoft",
  ...props
}: Omit<AuthChoiceButtonProps, "label"> & { label?: string }) => (
  <AuthChoiceButton
    icon={<MicrosoftLogo size={18} />}
    label={label}
    {...props}
  />
);
