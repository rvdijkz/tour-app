import type { Edition, Rider } from "../api/types";
import { MAIN_BUDGET, MAIN_POSITIONS, RESERVE_POSITIONS, totalValue } from "../entryForm";
import { NATIONALITY_POSITION, positionRole } from "../labels";
import { RiderSelect } from "./RiderSelect";

interface TeamFieldsProps {
  /** Rider ID per position; index 0 is position 1 */
  team: string[];
  riders: Rider[];
  settings: Edition["settings"];
  onChange: (team: string[]) => void;
}

/** The fourteen team positions, with the two budgets. */
export function TeamFields({ team, riders, settings, onChange }: TeamFieldsProps) {
  function ridersFor(position: number): Rider[] {
    if (position !== NATIONALITY_POSITION) {
      return riders;
    }
    const chosen = team[position - 1];
    return riders.filter((rider) => rider.nationality === settings.position11Nationality || rider.id === chosen);
  }

  function choose(position: number, riderId: string) {
    // `with` returns a changed copy. React only notices a new array, not a change inside the old one.
    onChange(team.with(position - 1, riderId));
  }

  return (
    <section>
      <h3>Team</h3>
      <p>Position 11 must be a rider from {settings.position11Nationality}.</p>
      <table>
        <thead>
          <tr>
            <th className="number">Position</th>
            <th>Role</th>
            <th>Rider</th>
          </tr>
        </thead>
        <tbody>
          {team.map((riderId, index) => {
            const position = index + 1;
            return (
              // The index is a safe key here: positions never move, appear or disappear
              <tr key={position}>
                <td className="number">{position}</td>
                <td>{positionRole(position)}</td>
                <td>
                  <RiderSelect
                    label={`Position ${position}`}
                    riders={ridersFor(position)}
                    value={riderId}
                    taken={team}
                    onChange={(chosen) => choose(position, chosen)}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <Budget label="Positions 1-11" used={totalValue(team, riders, MAIN_POSITIONS)} limit={MAIN_BUDGET} />
      <Budget label="Reserves" used={totalValue(team, riders, RESERVE_POSITIONS)} limit={settings.reserveBudget} />
    </section>
  );
}

interface BudgetProps {
  label: string;
  used: number;
  limit: number;
}

function Budget({ label, used, limit }: BudgetProps) {
  const exceeded = used > limit;
  return (
    <p className={exceeded ? "error" : undefined}>
      {label}: {used} of {limit} used
      {exceeded && `, ${used - limit} too much`}
    </p>
  );
}
