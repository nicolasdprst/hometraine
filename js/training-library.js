// Bibliothèque déterministe d'entraînements CycloDash.
(function (root) {
    'use strict';

    const step = (type, minutes, desc, targetPct) => ({
        type, duration: Math.round(minutes * 60), desc,
        target_pct: targetPct || ({ Z1: 0.50, Z2: 0.68, Z3: 0.84, Z4: 0.98, Z5: 1.12, Z6: 1.30 }[type] || null)
    });
    const cadenceStep = (type, minutes, desc, targetPct, cadenceTarget, cadenceMin, cadenceMax) => ({
        ...step(type, minutes, desc, targetPct),
        cadence_target: cadenceTarget,
        cadence_min: cadenceMin || cadenceTarget - 5,
        cadence_max: cadenceMax || cadenceTarget + 5
    });
    const testStep = (type, minutes, desc, targetPct, rpe, effortCue) => ({
        ...step(type, minutes, desc, targetPct),
        rpe,
        effort_cue: effortCue
    });
    const repeat = (count, entries) => Array(count).fill(null).flatMap(() => entries.map(item => ({ ...item })));
    const workout = (id, name, category, objective, difficulty, description, steps, extra = {}) => ({
        id, name, category, objective, difficulty, description, steps,
        duration_seconds: steps.reduce((sum, item) => sum + item.duration, 0),
        requires_ftp: extra.requires_ftp !== false,
        is_ftp_test: !!extra.is_ftp_test,
        activity_type: extra.activity_type || 'cycling',
        auto_resistance: !!extra.auto_resistance
    });
    const ellipticalStep = (minutes, desc, resistanceTarget, cadenceTarget, cadenceMin, cadenceMax) => ({
        ...step('ELL', minutes, desc, 0.50),
        resistance_target: resistanceTarget,
        ...(cadenceTarget ? { cadence_target: cadenceTarget, cadence_min: cadenceMin || cadenceTarget - 5, cadence_max: cadenceMax || cadenceTarget + 5 } : {})
    });

    const list = [
        workout('discovery15', 'Découverte 15 minutes', 'Découverte', 'Prendre en main le home trainer', 1, 'Une première séance courte, souple et sans pression.', [step('Z1', 5, 'Mise en route'), step('Z2', 7, 'Pédalage facile'), step('Z1', 3, 'Retour au calme')], { requires_ftp: false }),
        workout('easy20', 'Endurance facile 20 minutes', 'Découverte', 'Développer une première base aérobie', 1, 'Une séance accessible, pilotable au ressenti si votre FTP est inconnue.', [step('Z1', 5, 'Échauffement'), step('Z2', 12, 'Endurance facile'), step('Z1', 3, 'Retour au calme')], { requires_ftp: false }),
        workout('progressive30', 'Sortie progressive 30 minutes', 'Découverte', 'Apprendre à doser son effort', 2, 'L’intensité augmente doucement sans dépasser le tempo.', [step('Z1', 6, 'Mise en route'), step('Z2', 10, 'Endurance'), step('Z3', 9, 'Tempo confortable', 0.80), step('Z1', 5, 'Retour au calme')]),
        workout('endurance30', 'Endurance fondamentale 30 minutes', 'Endurance', 'Construire l’endurance aérobie', 2, 'Un effort régulier où la conversation reste possible.', [step('Z1', 5, 'Échauffement'), step('Z2', 20, 'Endurance régulière'), step('Z1', 5, 'Retour au calme')]),
        workout('endurance45', 'Endurance fondamentale 45 minutes', 'Endurance', 'Consolider la base aérobie', 2, 'Une séance stable et modérée pour accumuler du temps utile.', [step('Z1', 8, 'Échauffement'), step('Z2', 32, 'Endurance régulière'), step('Z1', 5, 'Retour au calme')]),
        workout('endurance60', 'Endurance longue 60 minutes', 'Endurance', 'Augmenter la capacité à soutenir un effort', 3, 'Une heure principalement en endurance, sans pic inutile.', [step('Z1', 10, 'Échauffement'), step('Z2', 45, 'Endurance longue'), step('Z1', 5, 'Retour au calme')]),
        workout('endurance90', 'Endurance longue 90 minutes', 'Endurance', 'Développer l’endurance de longue durée', 3, 'Une sortie longue à intensité maîtrisée.', [step('Z1', 10, 'Échauffement'), step('Z2', 70, 'Endurance longue'), step('Z3', 5, 'Tempo souple', 0.80), step('Z1', 5, 'Retour au calme')]),
        workout('tempo-progressive', 'Tempo progressif', 'Tempo / Sweet Spot', 'Améliorer la tenue d’un effort soutenu', 3, 'Trois paliers progressifs, de l’endurance au tempo.', [step('Z1', 8, 'Échauffement'), step('Z2', 8, 'Endurance'), step('Z3', 8, 'Tempo 1', 0.80), step('Z3', 8, 'Tempo 2', 0.88), step('Z1', 6, 'Retour au calme')]),
        workout('sweetspot', 'Sweet Spot 2 × 10 minutes', 'Tempo / Sweet Spot', 'Accumuler du travail proche du seuil', 3, 'Deux blocs soutenus mais contrôlés, séparés par une récupération.', [step('Z2', 10, 'Échauffement'), step('Z3', 10, 'Sweet Spot 1', 0.90), step('Z1', 5, 'Récupération'), step('Z3', 10, 'Sweet Spot 2', 0.90), step('Z1', 5, 'Retour au calme')]),
        workout('sweetspot-3x8', 'Sweet Spot 3 × 8 minutes', 'Tempo / Sweet Spot', 'Répéter des efforts soutenus', 4, 'Trois blocs réguliers juste sous le seuil.', [step('Z2', 10, 'Échauffement'), ...repeat(3, [step('Z3', 8, 'Sweet Spot', 0.90), step('Z1', 4, 'Récupération')]), step('Z1', 5, 'Retour au calme')]),
        workout('threshold-3x6', 'Seuil 3 × 6 minutes', 'Seuil', 'Améliorer la puissance au seuil', 4, 'Trois efforts proches de la FTP avec récupération complète.', [step('Z2', 12, 'Échauffement'), ...repeat(3, [step('Z4', 6, 'Effort au seuil', 0.98), step('Z1', 4, 'Récupération')]), step('Z1', 6, 'Retour au calme')]),
        workout('threshold-2x12', 'Seuil 2 × 12 minutes', 'Seuil', 'Soutenir plus longtemps la puissance au seuil', 5, 'Deux longs blocs exigeants réservés aux profils préparés.', [step('Z2', 12, 'Échauffement'), step('Z4', 12, 'Seuil 1', 0.98), step('Z1', 6, 'Récupération'), step('Z4', 12, 'Seuil 2', 0.98), step('Z1', 8, 'Retour au calme')]),
        workout('intervals3030', 'Intervalles 30/30', 'VO2max', 'Découvrir les efforts courts et intenses', 4, 'Dix répétitions de 30 secondes, sans sprint maximal.', [step('Z2', 10, 'Échauffement'), ...repeat(10, [step('Z5', 0.5, 'Effort intense', 1.15), step('Z1', 0.5, 'Récupération')]), step('Z1', 10, 'Retour au calme')]),
        workout('vo2-4x3', 'Intervalles 4 × 3 minutes', 'VO2max', 'Développer la puissance aérobie', 5, 'Quatre efforts intenses et réguliers, jamais des sprints.', [step('Z2', 12, 'Échauffement'), ...repeat(4, [step('Z5', 3, 'VO2max', 1.12), step('Z1', 3, 'Récupération')]), step('Z1', 8, 'Retour au calme')]),
        workout('vo2-5x3', 'Intervalles 5 × 3 minutes', 'VO2max', 'Augmenter la tolérance aux efforts intenses', 5, 'Une séance avancée à réserver aux semaines bien assimilées.', [step('Z2', 12, 'Échauffement'), ...repeat(5, [step('Z5', 3, 'VO2max', 1.12), step('Z1', 3, 'Récupération')]), step('Z1', 8, 'Retour au calme')]),
        workout('recovery20', 'Récupération active 20 minutes', 'Récupération', 'Faire tourner les jambes sans charge', 1, 'Très facile : réduisez encore l’intensité si nécessaire.', [step('Z1', 20, 'Pédalage très souple', 0.48)], { requires_ftp: false }),
        workout('recovery30', 'Récupération active 30 minutes', 'Récupération', 'Favoriser une reprise douce', 1, 'Une demi-heure facile, sans objectif de performance.', [step('Z1', 5, 'Mise en route', 0.45), step('Z1', 20, 'Récupération active', 0.50), step('Z1', 5, 'Retour au calme', 0.45)], { requires_ftp: false }),
        workout('ftp-test-20', 'Test FTP guidé', 'Évaluation', 'Estimer la FTP à partir d’un effort de 20 minutes', 5, 'Le test est guidé uniquement au ressenti : aucune cible de watts n’est utilisée. Pendant les 20 minutes, tenez le meilleur effort régulier que vous pouvez soutenir jusqu’au bout.', [
            testStep('Z1', 8, 'Échauffement facile', 0.50, '2–3/10', 'Très facile, respiration calme'),
            testStep('Z2', 5, 'Montée progressive', 0.70, '4–6/10', 'Augmentez progressivement sans vous fatiguer'),
            testStep('Z4', 3, 'Préparation soutenue', 0.95, '7/10', 'Soutenu mais encore maîtrisé'),
            testStep('Z1', 4, 'Récupération', 0.50, '2/10', 'Pédalez très souplement'),
            testStep('Z4', 20, 'Effort test régulier', 1.00, '9/10', 'Meilleur effort régulier soutenable 20 min ; partez prudemment'),
            testStep('Z1', 10, 'Retour au calme', 0.50, '1–2/10', 'Relâchez progressivement l’effort')
        ], { is_ftp_test: true, requires_ftp: false }),
        workout('cadence30', 'Endurance & vélocité 30 minutes', 'Vélocité', 'Améliorer la fluidité du pédalage', 2, 'Une endurance légère ponctuée de séquences de vélocité, sans hausse brutale de puissance.', [step('Z1', 5, 'Échauffement'), ...repeat(4, [step('Z2', 4, 'Endurance souple'), cadenceStep('Z2', 1, 'Vélocité contrôlée', 0.65, 100, 95, 105)]), step('Z1', 5, 'Retour au calme')], { cadence_focus: true }),
        workout('spin-ups-25', 'Spin-ups 6 × 30 secondes', 'Vélocité', 'Déverrouiller la cadence et la coordination', 2, 'De courtes accélérations de cadence, avec une puissance qui reste facile à contrôler.', [step('Z1', 6, 'Échauffement'), ...repeat(6, [cadenceStep('Z2', 0.5, 'Spin-up', 0.60, 110, 105, 115), step('Z1', 1.5, 'Récupération')]), step('Z1', 7, 'Retour au calme')], { cadence_focus: true, requires_ftp: false }),
        workout('cadence-pyramid-35', 'Pyramide de vélocité', 'Vélocité', 'Explorer différentes cadences avec contrôle', 3, 'Une progression de 80 à 110 tr/min puis retour, sans forcer sur les watts.', [step('Z1', 7, 'Échauffement'), cadenceStep('Z2', 4, 'Cadence 80 tr/min', 0.65, 80), cadenceStep('Z2', 4, 'Cadence 90 tr/min', 0.65, 90), cadenceStep('Z2', 4, 'Cadence 100 tr/min', 0.65, 100), cadenceStep('Z2', 4, 'Cadence 110 tr/min', 0.65, 110), cadenceStep('Z2', 4, 'Cadence 90 tr/min', 0.65, 90), step('Z1', 8, 'Retour au calme')], { cadence_focus: true }),
        workout('cadence-endurance-45', 'Endurance à cadence stable', 'Vélocité', 'Stabiliser une cadence efficace', 3, 'Une séance d’endurance où la priorité est de tenir une cadence régulière et relâchée.', [step('Z1', 8, 'Échauffement'), cadenceStep('Z2', 25, 'Cadence stable', 0.68, 90, 85, 95), cadenceStep('Z2', 5, 'Vélocité finale', 0.65, 100, 95, 105), step('Z1', 7, 'Retour au calme')], { cadence_focus: true }),
        workout('force-cadence-40', 'Force & vélocité 4 × 5 minutes', 'Force / Musculaire', 'Développer la force spécifique sans perdre la technique', 4, 'Des blocs à cadence basse, suivis d’une relance souple à cadence normale. Restez assis et évitez de dépasser la cible de puissance.', [step('Z1', 8, 'Échauffement'), ...repeat(4, [cadenceStep('Z3', 5, 'Force assise', 0.85, 60, 55, 65), cadenceStep('Z1', 3, 'Relance souple', 0.55, 90, 85, 95)]), step('Z1', 8, 'Retour au calme')], { cadence_focus: true }),
        workout('endurance75', 'Endurance longue 75 minutes', 'Endurance', 'Accumuler du temps en aisance aérobie', 3, 'Une séance longue et régulière pour construire la base sans épuisement.', [step('Z1', 10, 'Échauffement'), step('Z2', 55, 'Endurance régulière'), step('Z3', 5, 'Tempo souple', 0.80), step('Z1', 5, 'Retour au calme')]),
        workout('tempo-2x15', 'Tempo 2 × 15 minutes', 'Tempo / Sweet Spot', 'Soutenir un effort soutenu et régulier', 4, 'Deux blocs tempo à intensité contrôlée, avec une récupération suffisante.', [step('Z2', 10, 'Échauffement'), step('Z3', 15, 'Tempo 1', 0.82), step('Z1', 6, 'Récupération'), step('Z3', 15, 'Tempo 2', 0.86), step('Z1', 8, 'Retour au calme')]),
        workout('sweetspot-4x8', 'Sweet Spot 4 × 8 minutes', 'Tempo / Sweet Spot', 'Accumuler du temps proche du seuil', 4, 'Quatre blocs efficaces et répétables, sans basculer dans le maximal.', [step('Z2', 10, 'Échauffement'), ...repeat(4, [step('Z3', 8, 'Sweet Spot', 0.90), step('Z1', 4, 'Récupération')]), step('Z1', 6, 'Retour au calme')]),
        workout('over-under-3x10', 'Over-under 3 × 10 minutes', 'Seuil', 'Apprendre à relancer autour du seuil', 5, 'Alterne deux minutes juste sous le seuil et une minute au-dessus, avec régularité.', [step('Z2', 12, 'Échauffement'), ...repeat(3, [step('Z3', 2, 'Sous le seuil', 0.88), step('Z4', 1, 'Au-dessus du seuil', 1.05), step('Z3', 2, 'Sous le seuil', 0.88), step('Z4', 1, 'Au-dessus du seuil', 1.05), step('Z3', 2, 'Sous le seuil', 0.88), step('Z1', 4, 'Récupération')]), step('Z1', 8, 'Retour au calme')]),
        workout('threshold-4x8', 'Seuil 4 × 8 minutes', 'Seuil', 'Augmenter le temps cumulé à la FTP', 5, 'Quatre blocs proches de la FTP, à cadence naturelle et sans sprint.', [step('Z2', 12, 'Échauffement'), ...repeat(4, [step('Z4', 8, 'Seuil contrôlé', 0.98), step('Z1', 4, 'Récupération')]), step('Z1', 8, 'Retour au calme')]),
        workout('vo2-6x2', 'VO2max 6 × 2 minutes', 'VO2max', 'Développer la puissance aérobie sur des efforts courts', 5, 'Six efforts intenses mais réguliers : gardez une cadence vive et une technique propre.', [step('Z2', 12, 'Échauffement'), ...repeat(6, [step('Z5', 2, 'VO2max', 1.15), step('Z1', 3, 'Récupération')]), step('Z1', 8, 'Retour au calme')]),
        workout('forty-twenty', 'Intervalles 40/20', 'VO2max', 'Répéter des efforts courts à haute intensité', 5, 'Une séance dynamique avec 40 secondes d’effort et 20 secondes de récupération.', [step('Z2', 10, 'Échauffement'), ...repeat(12, [step('Z5', 0.667, 'Effort intense', 1.15), step('Z1', 0.333, 'Récupération')]), step('Z1', 10, 'Retour au calme')]),
        workout('sprint-neuro-30', 'Sprints neuromusculaires', 'Vélocité', 'Améliorer la coordination et la vivacité', 3, 'Des sprints très courts, réalisés uniquement si la position et le vélo sont parfaitement maîtrisés.', [step('Z1', 10, 'Échauffement'), ...repeat(8, [cadenceStep('Z2', 0.167, 'Sprint 10 secondes', 0.70, 120, 110, 140), step('Z1', 2.833, 'Récupération complète')]), step('Z1', 8, 'Retour au calme')], { cadence_focus: true, requires_ftp: false }),
        workout('recovery-cadence-25', 'Récupération & pédalage rond', 'Récupération', 'Récupérer activement en gardant un geste fluide', 1, 'Une séance très facile avec une cadence libre, légère et sans tension.', [cadenceStep('Z1', 5, 'Mise en route', 0.45, 80, 75, 90), cadenceStep('Z1', 15, 'Pédalage rond', 0.50, 90, 80, 100), step('Z1', 5, 'Retour au calme', 0.45)], { cadence_focus: true, requires_ftp: false }),

        // Séances dédiées à l'elliptique : la résistance est un niveau FTMS réel,
        // elle n'est jamais convertie en watts ni envoyée aux anciennes consoles.
        workout('elliptical-endurance-25', 'Elliptique · Endurance fluide', 'Endurance', 'Construire une base aérobie régulière', 2, 'Une séance continue avec une résistance modérée et une cadence confortable.', [ellipticalStep(5, 'Mise en route', 2, 50, 45, 55), ellipticalStep(15, 'Endurance fluide', 4, 60, 55, 65), ellipticalStep(5, 'Retour au calme', 1, 45, 40, 50)], { activity_type: 'elliptical', auto_resistance: true, requires_ftp: false }),
        workout('elliptical-hills-30', 'Elliptique · Parcours vallonné', 'Force / Musculaire', 'Renforcer la poussée et la tenue de l’effort', 3, 'Des paliers de résistance progressifs, sans chercher le sprint.', [ellipticalStep(6, 'Échauffement', 2, 50, 45, 55), ellipticalStep(6, 'Côte douce', 5, 58, 53, 63), ellipticalStep(5, 'Côte soutenue', 7, 62, 57, 67), ellipticalStep(6, 'Récupération active', 3, 55, 50, 60), ellipticalStep(7, 'Retour au calme', 1, 45, 40, 50)], { activity_type: 'elliptical', auto_resistance: true, requires_ftp: false }),
        workout('elliptical-intervals-25', 'Elliptique · Intervalles 6 × 1 min', 'VO2max', 'Alterner des efforts courts et des récupérations maîtrisées', 4, 'Six efforts dynamiques à résistance contrôlée, séparés par une récupération complète.', [ellipticalStep(5, 'Échauffement', 2, 50, 45, 55), ...repeat(6, [ellipticalStep(1, 'Effort dynamique', 7, 70, 65, 75), ellipticalStep(2, 'Récupération', 3, 52, 47, 57)]), ellipticalStep(2, 'Retour au calme', 1, 45, 40, 50)], { activity_type: 'elliptical', auto_resistance: true, requires_ftp: false }),
        workout('elliptical-recovery-20', 'Elliptique · Récupération douce', 'Récupération', 'Bouger sans fatigue supplémentaire', 1, 'Une séance courte à faible résistance, idéale après une séance exigeante.', [ellipticalStep(5, 'Mise en route', 1, 45, 40, 50), ellipticalStep(10, 'Récupération douce', 2, 50, 45, 55), ellipticalStep(5, 'Retour au calme', 1, 40, 35, 45)], { activity_type: 'elliptical', auto_resistance: true, requires_ftp: false })
    ];

    const byId = Object.freeze(list.reduce((map, item) => { map[item.id] = item; return map; }, {}));
    const api = Object.freeze({ list: Object.freeze(list), byId, get: id => byId[id] || null });
    root.CycloTrainingLibrary = api;
})(typeof window !== 'undefined' ? window : globalThis);
