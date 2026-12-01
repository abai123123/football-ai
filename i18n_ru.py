"""Russian team names for texts written by the server."""
TEAMS = {
    "Argentina": "Аргентина", "France": "Франция", "Brazil": "Бразилия", "England": "Англия",
    "Spain": "Испания", "Germany": "Германия", "Portugal": "Португалия", "Netherlands": "Нидерланды",
    "Belgium": "Бельгия", "Croatia": "Хорватия", "Morocco": "Марокко", "Japan": "Япония",
    "South Korea": "Южная Корея", "United States": "США", "Mexico": "Мексика", "Senegal": "Сенегал",
    "Canada": "Канада", "Australia": "Австралия", "Poland": "Польша", "Switzerland": "Швейцария",
    "Serbia": "Сербия", "Cameroon": "Камерун", "Ghana": "Гана", "Uruguay": "Уругвай",
    "Denmark": "Дания", "Tunisia": "Тунис", "Saudi Arabia": "Саудовская Аравия", "Iran": "Иран",
    "Qatar": "Катар", "Ecuador": "Эквадор", "Wales": "Уэльс", "Costa Rica": "Коста-Рика",
    "Italy": "Италия", "Scotland": "Шотландия", "Hungary": "Венгрия", "Austria": "Австрия",
    "Slovenia": "Словения", "Slovakia": "Словакия", "Romania": "Румыния", "Ukraine": "Украина",
    "Turkey": "Турция", "Georgia": "Грузия", "Czech Republic": "Чехия", "Albania": "Албания",
}


def team_ru(name):
    return TEAMS.get(name, name)
