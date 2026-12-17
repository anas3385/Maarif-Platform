<?php

it('ships the Nebras logo family as self-contained SVG', function (string $file) {
    $svg = simplexml_load_file(__DIR__.'/../../public/'.$file.'.svg');
    expect($svg->getName())->toBe('svg')
        ->and((string) $svg['viewBox'])->not->toBeEmpty()
        ->and($svg->xpath('//*[local-name()="script" or local-name()="image"]'))->toBe([]);
})->with(['mark', 'logo', 'logo-inverse']);
