import React from "react";
import { getRegionMarker, RUNETERRA_ID, RUNETERRA_DEF, ARAM_ID, ARAM_DEF } from "../../data/regions.js";

export default function AdminMap({ regionsData, helpers, onSelectRegion }) {
  const countHelpers = (regionId) =>
    helpers.filter(
      (h) => h.regionIds.includes(regionId) || h.regionIds.includes(RUNETERRA_ID)
    ).length;

  return (
    <div className="admin-map-grid">
      {Object.values(regionsData)
        .sort((a, b) => a.order - b.order)
        .map((region) => (
          <button
            key={region.id}
            className="admin-region-card"
            style={{ "--card-color": region.themeColor }}
            onClick={() => onSelectRegion(region.id)}
          >
            {getRegionMarker(region.id) && (
              <img src={getRegionMarker(region.id)} alt="" />
            )}
            <span className="name">{region.name}</span>
            <span className="meta">
              {region.questionBank.length} سؤال · {countHelpers(region.id)} مساعد
            </span>
          </button>
        ))}

      {/* بطاقة رونتيرا - مش منطقة فعلية، بس مكان لإدارة المساعدين المشتركين بين كل المناطق */}
      <button
        className="admin-region-card runeterra-card"
        style={{ "--card-color": RUNETERRA_DEF.themeColor }}
        onClick={() => onSelectRegion(RUNETERRA_ID)}
      >
        <img src={RUNETERRA_DEF.defaultMarker} alt="" />
        <span className="name">{RUNETERRA_DEF.name}</span>
        <span className="meta">
          {helpers.filter((h) => h.regionIds.includes(RUNETERRA_ID)).length} مساعد مشترك
        </span>
      </button>

      {/* بطاقة أرام - وضع لعب خاص، بنعدّل منها عنوان ونص الإنترو */}
      <button
        className="admin-region-card runeterra-card"
        style={{ "--card-color": ARAM_DEF.themeColor }}
        onClick={() => onSelectRegion(ARAM_ID)}
      >
        <img src={ARAM_DEF.defaultMarker} alt="" />
        <span className="name">{ARAM_DEF.name}</span>
        <span className="meta">وضع لعب خاص</span>
      </button>
    </div>
  );
}
