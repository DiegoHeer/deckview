// The phone remote fills the phone screen: no app header, no upload zone.
export default function RemoteLayout({ children }: LayoutProps<"/">) {
  return <div className="flex min-h-dvh flex-col">{children}</div>;
}
