<?php

declare(strict_types=1);

namespace OpenVision;

/** The rules of a configurator. The browser follows the same ones (`web/src/scene/configurator.ts`), and `tests/configurator.json` checks both. */
final class Configurator
{
    /**
     * What a visitor chose, checked against what can be chosen.
     *
     * @param array<string, mixed> $configurator
     * @param mixed $selection options by step: `{"step": ["option"]}`
     * @return ?array{selection: array<string, list<string>>, lines: list<array{title: string, options: list<string>}>, extra: float} null if it is incomplete or not possible
     */
    public static function evaluate(array $configurator, mixed $selection): ?array
    {
        if (!$configurator['enabled'] || !is_array($selection)) {
            return null;
        }
        $chosen = $valid = $lines = [];
        $extra = 0.0;
        $allowed = static function (array $only) use (&$chosen): bool {
            return $only === [] || array_intersect($only, $chosen) !== [];
        };
        foreach ($configurator['steps'] as $step) {
            $picks = $selection[$step['id']] ?? [];
            unset($selection[$step['id']]);
            if (!is_array($picks)) {
                return null;
            }
            // A choice within a step does not change what else the step offers.
            $offered = $allowed($step['only']) ? array_filter($step['options'], static fn (array $option): bool => $allowed($option['only'])) : [];
            $options = array_values(array_filter($offered, static fn (array $option): bool => in_array($option['id'], $picks, true)));
            if (count($options) !== count($picks) || (!$step['multiple'] && count($options) > 1) || ($step['required'] && $offered !== [] && $options === [])) {
                return null;
            }
            if ($options === []) {
                continue;
            }
            $valid[$step['id']] = array_column($options, 'id');
            array_push($chosen, ...$valid[$step['id']]);
            $lines[] = ['title' => $step['title'], 'options' => array_column($options, 'label')];
            $extra += array_sum(array_column($options, 'price'));
        }

        return $selection === [] ? ['selection' => $valid, 'lines' => $lines, 'extra' => (float) $extra] : null;
    }
}
