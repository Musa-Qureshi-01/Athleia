"use client";
import { useConsole } from "./ConsoleContext";
import { AppRow, PageTitle, State, resources } from "./ConsoleUI";
export default function SavedResources({
  recent = false,
}: {
  recent?: boolean;
}) {
  const { identity, prefs, available } = useConsole();
  const entries = [...available, ...resources(identity)];
  const list = (
    recent ? prefs.recent.map((v) => v.id) : prefs.favorites
  ).flatMap((id) => entries.filter((e) => e.id === id));
  return (
    <div className="ax-page">
      <PageTitle
        description={
          recent
            ? "Applications and resources you have opened in this workspace."
            : "Your pinned applications and resources in this workspace."
        }
      />
      {list.length ? (
        <div className="ax-list">
          {list.map((e) => (
            <AppRow
              entry={e}
              key={e.id}
              pinnable
              meta={
                recent
                  ? new Date(
                      prefs.recent.find((v) => v.id === e.id)!.at,
                    ).toLocaleString()
                  : e.description
              }
            />
          ))}
        </div>
      ) : (
        <State title={recent ? "No recent activity" : "No favorites yet"}>
          {recent
            ? "Open an application to begin your history."
            : "Use the star beside an application or document to pin it here."}
        </State>
      )}
    </div>
  );
}
