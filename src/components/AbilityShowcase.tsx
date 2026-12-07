"use client";

import Image from "next/image";
import { Fragment, useState } from "react";
import { STEAM_CDN, abilityVideo } from "@/lib/dota";
import type { Ability } from "@/lib/opendota";

const INNATE_ICON = STEAM_CDN + "/apps/dota2/images/dota_react/icons/innate_icon.png";

export function AbilityShowcase({ heroShort, abilities }: { heroShort: string; abilities: Ability[] }) {
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const a = abilities[index];
  if (!a) return <div className="panel empty-state">No ability data for this hero.</div>;

  const icon = STEAM_CDN + a.img;
  const meta: [string, string | null][] = [
    ["Ability", a.behavior.join(", ") || null],
    ["Affects", a.targetTeam],
    ["Damage type", a.damageType],
    ["Pierces debuff immunity", a.piercesImmunity],
    ["Dispellable", a.dispellable],
  ];

  return (
    <div className="abilities">
      <div className="abilities__picker" role="tablist" aria-label="Abilities">
        {abilities.map((ab, i) => (
          <Fragment key={ab.key}>
            {ab.secondary && !abilities[i - 1]?.secondary && i > 0 && <span className="abilities__sep" aria-hidden />}
            <button
              type="button"
              role="tab"
              aria-selected={i === index}
              className={
                "ability-btn" +
                (i === index ? " is-active" : "") +
                (ab.innate ? " is-innate" : "") +
                (ab.secondary ? " is-secondary" : "")
              }
              onClick={() => setIndex(i)}
              title={ab.name}
            >
              <AbilityIcon src={STEAM_CDN + ab.img} name={ab.name} size={72} innate={ab.innate} />
              {ab.innate && <span className="ability-btn__tag">Innate</span>}
            </button>
          </Fragment>
        ))}
      </div>

      <div className="abilities__body panel">
        <div className="abilities__video">
          {failed[a.key] ? (
            <div className="abilities__novideo">
              <AbilityIcon src={icon} name={a.name} size={128} innate={a.innate} />
              <span className="muted">No preview available</span>
            </div>
          ) : (
            // key forces a fresh element so the new clip loads and autoplays.
            <video key={a.key} autoPlay muted loop playsInline preload="auto">
              <source src={abilityVideo(heroShort, a.key, "webm")} type="video/webm" />
              <source
                src={abilityVideo(heroShort, a.key, "mp4")}
                type="video/mp4"
                onError={() => setFailed((f) => ({ ...f, [a.key]: true }))}
              />
            </video>
          )}
        </div>

        <div className="abilities__info">
          <div className="abilities__title">
            <AbilityIcon src={icon} name={a.name} size={56} innate={a.innate} />
            <div>
              <h3>{a.name}</h3>
              {a.innate && <span className="badge">Innate</span>}
            </div>
          </div>

          <p className="abilities__desc">{a.desc}</p>

          <dl className="abilities__meta">
            {meta
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
          </dl>

          {a.attributes.length > 0 && (
            <dl className="abilities__attrs">
              {a.attributes.map((x) => (
                <div key={x.label}>
                  <dt>{x.label}</dt>
                  <dd>{x.value}</dd>
                </div>
              ))}
            </dl>
          )}

          {(a.cooldown || a.manaCost) && (
            <div className="abilities__costs">
              {a.cooldown && (
                <span className="cost cost--cd" title="Cooldown">
                  <i aria-hidden /> {a.cooldown}
                </span>
              )}
              {a.manaCost && (
                <span className="cost cost--mana" title="Mana cost">
                  <i aria-hidden /> {a.manaCost}
                </span>
              )}
            </div>
          )}

          {a.lore && <p className="abilities__lore">{a.lore}</p>}
        </div>
      </div>
    </div>
  );
}

/**
 * Ability icon. Valve has no art for most innate abilities, so those fall back to the
 * generic innate glyph dota2.com uses; anything else falls back to initials.
 */
function AbilityIcon(props: { src: string; name: string; size: number; innate?: boolean }) {
  // Remount per src so a failure on one ability doesn't stick to the next.
  return <AbilityIconInner key={props.src} {...props} />;
}

function AbilityIconInner({ src, name, size, innate }: { src: string; name: string; size: number; innate?: boolean }) {
  const [broken, setBroken] = useState(false);
  if (broken && innate) {
    return (
      <span className="ability-icon-innate" style={{ width: size, height: size }}>
        <Image src={INNATE_ICON} alt={name} width={size} height={size} quality={75} />
      </span>
    );
  }
  if (broken) {
    const initials = name
      .split(/[\s,.-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join("");
    return (
      <span className="ability-icon-fallback" style={{ width: size, height: size, fontSize: size * 0.36 }}>
        {initials}
      </span>
    );
  }
  return <Image src={src} alt={name} width={size} height={size} quality={75} onError={() => setBroken(true)} />;
}
